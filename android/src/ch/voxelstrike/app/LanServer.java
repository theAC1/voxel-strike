package ch.voxelstrike.app;

import android.content.Context;
import android.content.res.AssetManager;
import android.net.wifi.WifiManager;
import android.util.Base64;
import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.DataInputStream;
import java.io.EOFException;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.InterfaceAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Enumeration;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.UUID;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Eingebetteter HTTP- + RFC-6455-WebSocket-LAN-Server + UDP-Erkennung direkt in der Android-APK.
 * Ermöglicht lokale Mehrspieler-Runden (Koop & Klassisch VS) über Android-WLAN-Hotspot oder WLAN
 * komplett ohne PC, ohne Node.js und ohne Internet – auch für Gäste im Browser (Android, iOS, PC).
 */
public class LanServer {
    private static final String WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
    private static final int HARD_MAX_PLAYERS = 16;
    private static final int MAX_MSG = 16 * 1024 * 1024;
    private static final int DISC_PORT = 41234;

    private final Context ctx;
    private final AssetManager assets;
    private final ExecutorService pool = Executors.newCachedThreadPool();

    private volatile ServerSocket serverSocket;
    private volatile boolean running = false;
    private volatile int port = 8080;
    private volatile String roomName = "Spieler";
    private volatile String roomMode = "waves";
    private volatile int maxPlayers = 6;
    private volatile boolean hostHeadless = false;

    private final ConcurrentHashMap<Integer, WsClient> clients = new ConcurrentHashMap<>();
    /* Kurzzeitige Rückkehr bei WLAN-Abbruch, geschützt durch roomLock. */
    private static class Seat {
        final int id;
        final long until = System.nanoTime() + 60_000_000_000L;
        Seat(int id) { this.id = id; }
    }
    private final LinkedHashMap<String, Seat> returning = new LinkedHashMap<>();
    private final AtomicInteger nextId = new AtomicInteger(2);
    private final AtomicLong droppedFrames = new AtomicLong(0);
    private final AtomicLong bytesSent = new AtomicLong(0);
    private volatile WsClient hostClient = null;
    private final Object roomLock = new Object();

    /* UDP Auto-Discovery (Scanner) */
    private int scanEpoch;
    private volatile boolean scanning = false;
    private volatile DatagramSocket scanSocket;
    private WifiManager.MulticastLock mcastLock;
    private final ConcurrentHashMap<String, DiscoveredRoom> discovered = new ConcurrentHashMap<>();

    private static class DiscoveredRoom {
        String addr;
        String name;
        String mode;
        int players;
        int max;
        boolean headless;
        long seenAt;
    }

    private static class WsClient {
        final Socket socket;
        final OutputStream out;
        final ArrayBlockingQueue<byte[]> sendQ = new ArrayBlockingQueue<>(96);
        int id = 0;
        String role = null;
        String resume = "";
        String name = "Spieler";
        volatile boolean gone = false;
        volatile boolean hostGone = false;

        WsClient(Socket s) throws IOException {
            this.socket = s;
            this.out = s.getOutputStream();
        }
    }

    public LanServer(Context context) {
        this.ctx = context.getApplicationContext();
        this.assets = this.ctx.getAssets();
    }

    public synchronized String start(int preferredPort) {
        if (running && serverSocket != null && !serverSocket.isClosed()) {
            return buildStatusJson(true, null);
        }
        int p = preferredPort > 0 ? preferredPort : 8080;
        ServerSocket ss = null;
        for (int tries = 0; tries < 6; tries++) {
            try {
                ss = new ServerSocket();
                ss.setReuseAddress(true);
                ss.bind(new InetSocketAddress(p + tries), 32);
                this.port = p + tries;
                break;
            } catch (IOException e) {
                if (ss != null) try { ss.close(); } catch (IOException ignored) {}
                ss = null;
            }
        }
        if (ss == null) {
            return buildStatusJson(false, "Lokaler Port konnte nicht geöffnet werden.");
        }
        this.serverSocket = ss;
        this.running = true;
        clearRoom();

        final ServerSocket listener = ss;
        pool.execute(() -> acceptLoop(listener));
        pool.execute(() -> beaconLoop(listener));
        return buildStatusJson(true, null);
    }

    public synchronized void stop() {
        // Erst den Gästen die reguläre Abmeldung schicken. Sonst versuchen alle,
        // den absichtlich geschlossenen Raum erneut zu erreichen.
        synchronized (roomLock) {
            if (hostClient != null) dropClientLocked(hostClient);
        }
        running = false;
        ServerSocket ss = serverSocket;
        serverSocket = null;
        if (ss != null) try { ss.close(); } catch (IOException ignored) {}
        clearRoom();
    }

    public void setRoomInfo(String name, String mode) {
        if (name != null && !name.trim().isEmpty()) this.roomName = cleanName(name);
        if (mode != null && !mode.trim().isEmpty()) this.roomMode = mode.trim();
    }

    public void setRoomConfig(String name, String mode, int max, boolean headless) {
        setRoomInfo(name, mode);
        this.maxPlayers = Math.max(2, Math.min(HARD_MAX_PLAYERS, max));
        this.hostHeadless = headless;
    }

    public String getStatsJson() {
        try {
            int active = Math.max(0, clients.size() - (hostHeadless ? 1 : 0));
            JSONObject o = new JSONObject();
            o.put("players", active);
            o.put("max", maxPlayers);
            o.put("headless", hostHeadless);
            o.put("dropped", droppedFrames.get());
            o.put("bytes", bytesSent.get());
            return o.toString();
        } catch (Exception e) {
            return "{}";
        }
    }

    public String getUrlsJson() {
        JSONArray arr = new JSONArray();
        for (String u : getLanUrls()) arr.put(u);
        return arr.toString();
    }

    private String buildStatusJson(boolean ok, String err) {
        try {
            JSONObject o = new JSONObject();
            o.put("ok", ok);
            o.put("port", port);
            JSONArray urls = new JSONArray();
            for (String u : getLanUrls()) urls.put(u);
            o.put("urls", urls);
            if (err != null) o.put("error", err);
            return o.toString();
        } catch (Exception e) {
            return "{\"ok\":false,\"error\":\"JSON-Fehler\"}";
        }
    }

    private void clearRoom() {
        synchronized (roomLock) {
            for (WsClient c : new ArrayList<>(clients.values())) {
                c.gone = true;
                c.sendQ.offer(new byte[0]);
                try { c.socket.close(); } catch (IOException ignored) {}
            }
            clients.clear();
            returning.clear();
            hostClient = null;
            nextId.set(2);
        }
    }

    /* ---------- Netzwerk-Adressen (Hotspot & WLAN bevorzugen) ---------- */
    public List<String> getLanUrls() {
        List<String> primary = new ArrayList<>();
        List<String> secondary = new ArrayList<>();
        try {
            Enumeration<NetworkInterface> ifaces = NetworkInterface.getNetworkInterfaces();
            if (ifaces != null) {
                for (NetworkInterface ni : Collections.list(ifaces)) {
                    if (!ni.isUp() || ni.isLoopback() || ni.isVirtual()) continue;
                    String n = ni.getName().toLowerCase(Locale.ROOT);
                    if (n.startsWith("rmnet") || n.startsWith("ccmni") || n.startsWith("pdp")
                            || n.startsWith("tun") || n.startsWith("dummy") || n.startsWith("lo")) continue;
                    boolean pref = n.contains("ap") || n.contains("swlan") || n.contains("wlan") || n.contains("eth");
                    for (InetAddress ia : Collections.list(ni.getInetAddresses())) {
                        if (!(ia instanceof Inet4Address) || ia.isLoopbackAddress() || ia.isLinkLocalAddress()) continue;
                        String url = "http://" + ia.getHostAddress() + ":" + port;
                        if (pref) primary.add(url); else secondary.add(url);
                    }
                }
            }
        } catch (Exception ignored) {}
        primary.addAll(secondary);
        return primary;
    }

    private List<InetAddress> getBroadcastTargets() {
        List<InetAddress> out = new ArrayList<>();
        try {
            Enumeration<NetworkInterface> ifaces = NetworkInterface.getNetworkInterfaces();
            if (ifaces != null) {
                for (NetworkInterface ni : Collections.list(ifaces)) {
                    if (!ni.isUp() || ni.isLoopback()) continue;
                    String n = ni.getName().toLowerCase(Locale.ROOT);
                    if (n.startsWith("rmnet") || n.startsWith("ccmni") || n.startsWith("tun")) continue;
                    for (InterfaceAddress ia : ni.getInterfaceAddresses()) {
                        InetAddress b = ia.getBroadcast();
                        if (b instanceof Inet4Address) out.add(b);
                    }
                }
            }
        } catch (Exception ignored) {}
        try { out.add(InetAddress.getByName("255.255.255.255")); } catch (Exception ignored) {}
        return out;
    }

    /* ---------- UDP Auto-Discovery (Host-Beacon & Client-Scanner) ---------- */
    private void beaconLoop(ServerSocket listener) {
        try (DatagramSocket ds = new DatagramSocket()) {
            ds.setBroadcast(true);
            while (running && serverSocket == listener) {
                try {
                    if (hostClient != null) {
                        List<String> urls = getLanUrls();
                        if (!urls.isEmpty()) {
                            String primaryHost = urls.get(0).replace("http://", "");
                            int active = Math.max(0, clients.size() - (hostHeadless ? 1 : 0));
                            JSONObject j = new JSONObject();
                            j.put("app", "voxelstrike");
                            j.put("name", roomName);
                            j.put("mode", roomMode);
                            j.put("players", active);
                            j.put("max", maxPlayers);
                            j.put("headless", hostHeadless);
                            j.put("addr", primaryHost);
                            byte[] data = j.toString().getBytes(StandardCharsets.UTF_8);
                            for (InetAddress target : getBroadcastTargets()) {
                                try {
                                    ds.send(new DatagramPacket(data, data.length, target, DISC_PORT));
                                } catch (Exception ignored) {}
                            }
                        }
                    }
                    Thread.sleep(1500);
                } catch (InterruptedException ie) {
                    break;
                } catch (Exception ignored) {}
            }
        } catch (Exception ignored) {}
    }

    public synchronized void startScan() {
        if (scanning) return;
        scanning = true;
        final int epoch = ++scanEpoch;
        discovered.clear();
        try {
            WifiManager wm = (WifiManager) ctx.getSystemService(Context.WIFI_SERVICE);
            if (wm != null) {
                mcastLock = wm.createMulticastLock("voxelstrike_lan");
                mcastLock.setReferenceCounted(false);
                mcastLock.acquire();
            }
        } catch (Exception ignored) {}

        pool.execute(() -> {
            DatagramSocket ds = null;
            try {
                ds = new DatagramSocket(null);
                ds.setReuseAddress(true);
                ds.setBroadcast(true);
                ds.bind(new InetSocketAddress(DISC_PORT));
                ds.setSoTimeout(1200);
                synchronized (this) {
                    if (!scanning || epoch != scanEpoch) return;
                    scanSocket = ds;
                }
                byte[] buf = new byte[1024];
                while (scanning && scanSocket == ds) {
                    try {
                        DatagramPacket pkt = new DatagramPacket(buf, buf.length);
                        ds.receive(pkt);
                        String text = new String(pkt.getData(), 0, pkt.getLength(), StandardCharsets.UTF_8);
                        JSONObject j = new JSONObject(text);
                        if (!"voxelstrike".equals(j.optString("app"))) continue;
                        String addr = j.optString("addr", "");
                        if (addr.isEmpty() && pkt.getAddress() != null) {
                            addr = pkt.getAddress().getHostAddress() + ":" + j.optInt("port", 8080);
                        }
                        if (addr.isEmpty()) continue;
                        DiscoveredRoom r = new DiscoveredRoom();
                        r.addr = addr;
                        r.name = cleanName(j.optString("name", "Spieler"));
                        r.mode = j.optString("mode", "waves");
                        r.players = Math.max(0, j.optInt("players", 1));
                        r.max = Math.max(2, j.optInt("max", 6));
                        r.headless = j.optBoolean("headless", false);
                        r.seenAt = System.currentTimeMillis();
                        if (scanSocket == ds) discovered.put(addr, r);
                    } catch (java.net.SocketTimeoutException | org.json.JSONException ignored) {
                        // Ein fremdes Paket oder ein leeres Intervall beendet die Raumsuche nicht.
                    }
                }
            } catch (Exception ignored) {
            } finally {
                if (ds != null) ds.close();
                synchronized (this) {
                    if (epoch == scanEpoch) stopScan();
                }
            }
        });
    }

    public synchronized void stopScan() {
        scanning = false;
        DatagramSocket ds = scanSocket;
        scanSocket = null;
        if (ds != null) ds.close();
        if (mcastLock != null) {
            try { if (mcastLock.isHeld()) mcastLock.release(); } catch (Exception ignored) {}
            mcastLock = null;
        }
    }

    public String getDiscoveredJson() {
        long now = System.currentTimeMillis();
        JSONArray arr = new JSONArray();
        for (Map.Entry<String, DiscoveredRoom> e : discovered.entrySet()) {
            DiscoveredRoom r = e.getValue();
            if (now - r.seenAt > 6500) {
                discovered.remove(e.getKey());
                continue;
            }
            try {
                JSONObject o = new JSONObject();
                o.put("addr", r.addr);
                o.put("name", r.name);
                o.put("mode", r.mode);
                o.put("players", r.players);
                o.put("max", r.max);
                o.put("headless", r.headless);
                arr.put(o);
            } catch (Exception ignored) {}
        }
        return arr.toString();
    }

    /* ---------- HTTP & WebSocket Annahme-Schleife ---------- */
    private void acceptLoop(ServerSocket listener) {
        while (running && serverSocket == listener) {
            try {
                Socket s = listener.accept();
                pool.execute(() -> handleConnection(s));
            } catch (IOException e) {
                if (!running || listener.isClosed()) break;
            }
        }
    }

    private void handleConnection(Socket s) {
        try {
            s.setSoTimeout(15000);
            BufferedInputStream in = new BufferedInputStream(s.getInputStream());
            String reqLine = readLine(in);
            if (reqLine == null || reqLine.isEmpty()) { s.close(); return; }
            String[] parts = reqLine.split(" ");
            if (parts.length < 2) { s.close(); return; }
            String method = parts[0];
            String rawPath = parts[1];

            Map<String, String> headers = new HashMap<>();
            String line;
            while ((line = readLine(in)) != null && !line.isEmpty()) {
                int idx = line.indexOf(':');
                if (idx > 0) {
                    headers.put(line.substring(0, idx).trim().toLowerCase(Locale.ROOT),
                            line.substring(idx + 1).trim());
                }
            }

            if ("websocket".equalsIgnoreCase(headers.get("upgrade")) && headers.containsKey("sec-websocket-key")) {
                handleWebSocket(s, in, headers.get("sec-websocket-key"));
            } else {
                handleHttp(s, method, rawPath);
                s.close();
            }
        } catch (Exception ignored) {
            try { s.close(); } catch (IOException ignored2) {}
        }
    }

    /* ---------- HTTP: Spiel direkt aus APK-Assets an alle Geräte im WLAN ausliefern ---------- */
    private void handleHttp(Socket s, String method, String rawPath) throws IOException {
        OutputStream out = s.getOutputStream();
        if (!"GET".equals(method) && !"HEAD".equals(method)) {
            sendHttp(out, 405, "text/plain; charset=utf-8", "Nur GET".getBytes(StandardCharsets.UTF_8), false);
            return;
        }
        int q = rawPath.indexOf('?');
        String url = q >= 0 ? rawPath.substring(0, q) : rawPath;
        url = URLDecoder.decode(url, "UTF-8");
        if ("/".equals(url)) url = "/index.html";
        if (!isAllowedPath(url)) {
            sendHttp(out, 404, "text/plain; charset=utf-8", "Nicht gefunden".getBytes(StandardCharsets.UTF_8), false);
            return;
        }
        String assetPath = "www" + url;
        byte[] body;
        try (InputStream is = assets.open(assetPath)) {
            body = readAll(is);
        } catch (IOException e) {
            sendHttp(out, 404, "text/plain; charset=utf-8", "Nicht gefunden".getBytes(StandardCharsets.UTF_8), false);
            return;
        }
        sendHttp(out, 200, mimeOf(url), body, "HEAD".equals(method));
    }

    private boolean isAllowedPath(String url) {
        if (url.contains("..") || url.contains("\\")) return false;
        if ("/index.html".equals(url) || "/manifest.webmanifest".equals(url) || "/icon.svg".equals(url)) return true;
        return url.matches("^/(js/[\\w.-]+\\.js|css/[\\w.-]+\\.css|vendor/[\\w.-]+\\.css|assets/[\\w.-]+\\.(webp|png|jpg|svg))$");
    }

    private String mimeOf(String url) {
        if (url.endsWith(".html")) return "text/html; charset=utf-8";
        if (url.endsWith(".js")) return "text/javascript; charset=utf-8";
        if (url.endsWith(".css")) return "text/css; charset=utf-8";
        if (url.endsWith(".webmanifest")) return "application/manifest+json; charset=utf-8";
        if (url.endsWith(".svg")) return "image/svg+xml";
        if (url.endsWith(".webp")) return "image/webp";
        if (url.endsWith(".png")) return "image/png";
        if (url.endsWith(".jpg")) return "image/jpeg";
        return "application/octet-stream";
    }

    private void sendHttp(OutputStream out, int code, String type, byte[] body, boolean headOnly) throws IOException {
        String status = code == 200 ? "OK" : (code == 404 ? "Not Found" : "Method Not Allowed");
        String hdr = "HTTP/1.1 " + code + " " + status + "\r\n"
                + "Content-Type: " + type + "\r\n"
                + "Content-Length: " + body.length + "\r\n"
                + "Cache-Control: no-cache\r\n"
                + "Connection: close\r\n\r\n";
        out.write(hdr.getBytes(StandardCharsets.US_ASCII));
        if (!headOnly) out.write(body);
        out.flush();
    }

    /* ---------- WebSocket (RFC 6455, 100 % kompatibel zu server.js) ---------- */
    private void handleWebSocket(Socket s, BufferedInputStream bin, String key) throws Exception {
        MessageDigest sha1 = MessageDigest.getInstance("SHA-1");
        byte[] digest = sha1.digest((key + WS_GUID).getBytes(StandardCharsets.US_ASCII));
        String accept = Base64.encodeToString(digest, Base64.NO_WRAP);

        OutputStream out = s.getOutputStream();
        String resp = "HTTP/1.1 101 Switching Protocols\r\n"
                + "Upgrade: websocket\r\n"
                + "Connection: Upgrade\r\n"
                + "Sec-WebSocket-Accept: " + accept + "\r\n\r\n";
        out.write(resp.getBytes(StandardCharsets.US_ASCII));
        out.flush();

        s.setSoTimeout(0);
        s.setTcpNoDelay(true);
        try { s.setSendBufferSize(65536); } catch (Exception ignored) {}

        WsClient c = new WsClient(s);
        pool.execute(() -> writerLoop(c));
        DataInputStream din = new DataInputStream(bin);
        ByteArrayOutputStream frag = new ByteArrayOutputStream();

        try {
            while (running && !c.gone) {
                int b0 = din.readUnsignedByte();
                int b1 = din.readUnsignedByte();
                boolean fin = (b0 & 0x80) != 0;
                int op = b0 & 0x0F;
                boolean masked = (b1 & 0x80) != 0;
                long len = b1 & 0x7F;
                if (len == 126) len = din.readUnsignedShort();
                else if (len == 127) len = din.readLong();
                if (!masked || len < 0 || len > MAX_MSG) break;

                byte[] mask = new byte[4];
                din.readFully(mask);
                byte[] payload = new byte[(int) len];
                din.readFully(payload);
                for (int i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3];

                if (op == 8) break;
                if (op == 9) { sendFrame(c, payload, 10); continue; }
                if (op == 10) continue;
                if (op != 0 && op != 1) break;

                if (frag.size() + payload.length > MAX_MSG) break;
                frag.write(payload);
                if (fin) {
                    String text = new String(frag.toByteArray(), StandardCharsets.UTF_8);
                    frag.reset();
                    onWsMessage(c, text);
                }
            }
        } catch (EOFException ignored) {
        } catch (Exception ignored) {
        } finally {
            dropClient(c);
        }
    }

    private void writerLoop(WsClient c) {
        try {
            while (running && !c.gone) {
                byte[] frame = c.sendQ.take();
                if (c.gone || frame.length == 0) break;
                c.out.write(frame);
                bytesSent.addAndGet(frame.length);
                /* Nachfolgende wartende Frames direkt vor einem gemeinsamen Flush schreiben */
                byte[] next;
                while (!c.gone && (next = c.sendQ.poll()) != null) {
                    if (next.length == 0) return;
                    c.out.write(next);
                    bytesSent.addAndGet(next.length);
                }
                c.out.flush();
            }
        } catch (Exception ignored) {
            dropClient(c);
        } finally {
            // Nur dieser Thread schreibt. Die letzte Nachricht muss vor dem Schliessen raus.
            if (c.hostGone) {
                try {
                    c.out.write(buildFrame("{\"t\":\"hostgone\"}".getBytes(StandardCharsets.UTF_8), 1));
                    c.out.flush();
                } catch (IOException ignored) {}
                try { c.socket.close(); } catch (IOException ignored) {}
            }
        }
    }

    private void onWsMessage(WsClient c, String text) {
        if (c.gone) return;
        /* 60-Hz-Schnellpfad: Host-Broadcasts (u / s) ohne JSON-Parsen und einmalig als Frame kodiert weiterleiten */
        if ("host".equals(c.role)) {
            boolean isFast = text.startsWith("{\"t\":\"u\",");
            boolean isSnap = !isFast && text.startsWith("{\"t\":\"s\",");
            if (isFast || isSnap) {
                byte[] raw = buildFrame(text.getBytes(StandardCharsets.UTF_8), 1);
                for (WsClient o : clients.values()) {
                    if (o != c) enqueueFrame(o, raw, isFast);
                }
                return;
            }
        }

        JSONObject m;
        try { m = new JSONObject(text); } catch (Exception e) { return; }
        String t = m.optString("t", "");
        if (t.isEmpty()) return;

        if (c.role == null) {
            registerClient(c, m, t);
            return;
        }
        if ("host".equals(c.role)) {
            byte[] raw = buildFrame(text.getBytes(StandardCharsets.UTF_8), 1);
            if (m.has("to") && !m.isNull("to")) {
                int to = m.optInt("to", -1);
                WsClient target = clients.get(to);
                if (target != null && target != c) enqueueFrame(target, raw, false);
            } else {
                for (WsClient o : clients.values()) {
                    if (o != c) enqueueFrame(o, raw, false);
                }
            }
        } else {
            WsClient h = hostClient;
            if (h != null && ("p".equals(t) || "q".equals(t))) {
                try {
                    m.put("from", c.id);
                    m.remove("to");
                    sendText(h, m.toString());
                } catch (Exception ignored) {}
            }
        }
    }

    private void registerClient(WsClient c, JSONObject m, String t) {
        synchronized (roomLock) {
            if (c.gone || !running) return;
            try {
                if ("host".equals(t)) {
                    if (hostClient != null && hostClient != c) {
                        sendText(c, "{\"t\":\"error\",\"msg\":\"Auf diesem Gerät läuft bereits ein Spiel. Wähle Beitreten.\"}");
                        return;
                    }
                    c.role = "host";
                    c.id = 1;
                    c.name = cleanName(m.optString("name", "Spieler"));
                    roomName = c.name;
                    if (m.has("max")) maxPlayers = Math.max(2, Math.min(HARD_MAX_PLAYERS, m.optInt("max", maxPlayers)));
                    if (m.has("headless")) hostHeadless = m.optBoolean("headless", false);
                    droppedFrames.set(0);
                    bytesSent.set(0);
                    hostClient = c;
                    clients.put(1, c);
                    JSONObject reply = new JSONObject();
                    reply.put("t", "hosted");
                    reply.put("id", 1);
                    JSONArray urls = new JSONArray();
                    for (String u : getLanUrls()) urls.put(u);
                    reply.put("urls", urls);
                    sendText(c, reply.toString());
                } else if ("join".equals(t)) {
                    if (hostClient == null) {
                        sendText(c, "{\"t\":\"error\",\"msg\":\"Auf diesem Gerät läuft noch kein gehostetes Spiel.\"}");
                        return;
                    }
                    String key = m.optString("resume", "");
                    if (!key.isEmpty()) {
                        for (WsClient old : clients.values()) {
                            if (key.equals(old.resume)) {
                                dropClientLocked(old);
                                break;
                            }
                        }
                    }
                    Seat seat = returning.get(key);
                    if (!key.isEmpty() && (seat == null || System.nanoTime() - seat.until >= 0)) {
                        returning.remove(key);
                        sendText(c, "{\"t\":\"error\",\"expired\":true,\"msg\":\"Deine Partie ist nicht mehr verfügbar.\"}");
                        return;
                    }
                    int active = Math.max(0, clients.size() - (hostHeadless ? 1 : 0));
                    if (active >= maxPlayers) {
                        sendText(c, "{\"t\":\"error\",\"msg\":\"Das Spiel ist voll (" + maxPlayers + " Spieler).\"}");
                        return;
                    }
                    c.role = "client";
                    c.id = seat != null ? seat.id : nextId.getAndIncrement();
                    c.resume = key.isEmpty() ? UUID.randomUUID().toString() : key;
                    returning.remove(key);
                    c.name = cleanName(m.optString("name", "Spieler"));
                    clients.put(c.id, c);

                    JSONObject joined = new JSONObject();
                    joined.put("t", "joined");
                    joined.put("id", c.id);
                    joined.put("resume", c.resume);
                    sendText(c, joined.toString());

                    JSONObject notice = new JSONObject();
                    notice.put("t", "join");
                    notice.put("from", c.id);
                    notice.put("name", c.name);
                    sendText(hostClient, notice.toString());
                }
            } catch (Exception ignored) {}
        }
    }

    private void dropClient(WsClient c) {
        synchronized (roomLock) {
            dropClientLocked(c);
        }
    }

    private void dropClientLocked(WsClient c) {
        if (c.gone) return;
        c.gone = true;
        c.sendQ.offer(new byte[0]);
        try { c.socket.close(); } catch (IOException ignored) {}
        if ("host".equals(c.role)) {
            hostClient = null;
            for (WsClient o : new ArrayList<>(clients.values())) {
                if (o == c || o.gone) continue;
                o.hostGone = true;
                o.gone = true;
                o.sendQ.offer(new byte[0]);
            }
            clients.clear();
            returning.clear();
            nextId.set(2);
        } else if ("client".equals(c.role)) {
            clients.remove(c.id);
            returning.put(c.resume, new Seat(c.id));
            if (returning.size() > 64) returning.remove(returning.keySet().iterator().next());
            if (hostClient != null && !hostClient.gone) {
                sendText(hostClient, "{\"t\":\"leave\",\"from\":" + c.id + "}");
            }
        }
    }

    private void sendText(WsClient c, String text) {
        if (c == null || c.gone) return;
        enqueueFrame(c, buildFrame(text.getBytes(StandardCharsets.UTF_8), 1), false);
    }

    private void sendFrame(WsClient c, byte[] payload, int opcode) {
        if (c == null || c.gone) return;
        enqueueFrame(c, buildFrame(payload, opcode), false);
    }

    private void enqueueFrame(WsClient c, byte[] raw, boolean droppable) {
        if (c == null || c.gone) return;
        /* Langsame WLAN-Clients bekommen bei Stau veraltete 60-Hz-Positionspakete verworfen, ohne andere zu bremsen */
        if (droppable && c.sendQ.size() >= 6) {
            droppedFrames.incrementAndGet();
            return;
        }
        if (!c.sendQ.offer(raw) && !droppable) {
            c.sendQ.poll();
            c.sendQ.offer(raw);
        }
    }

    private static byte[] buildFrame(byte[] payload, int opcode) {
        int n = payload.length;
        int hdrLen = n < 126 ? 2 : (n < 65536 ? 4 : 10);
        byte[] out = new byte[hdrLen + n];
        out[0] = (byte) (0x80 | opcode);
        if (n < 126) {
            out[1] = (byte) n;
        } else if (n < 65536) {
            out[1] = 126;
            out[2] = (byte) ((n >> 8) & 0xFF);
            out[3] = (byte) (n & 0xFF);
        } else {
            out[1] = 127;
            long ln = n;
            for (int i = 7; i >= 0; i--) out[2 + (7 - i)] = (byte) ((ln >>> (i * 8)) & 0xFF);
        }
        System.arraycopy(payload, 0, out, hdrLen, n);
        return out;
    }

    private static String cleanName(String s) {
        if (s == null) return "Spieler";
        String out = s.replaceAll("[^\\p{L}\\p{N} _.-]", "").trim();
        if (out.length() > 14) out = out.substring(0, 14);
        return out.isEmpty() ? "Spieler" : out;
    }

    private static String readLine(InputStream in) throws IOException {
        ByteArrayOutputStream buf = new ByteArrayOutputStream();
        int b;
        while ((b = in.read()) != -1) {
            if (b == '\n') break;
            if (b != '\r') buf.write(b);
            if (buf.size() > 8192) break;
        }
        if (b == -1 && buf.size() == 0) return null;
        return new String(buf.toByteArray(), StandardCharsets.ISO_8859_1);
    }

    private static byte[] readAll(InputStream in) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int r;
        while ((r = in.read(buf)) != -1) out.write(buf, 0, r);
        return out.toByteArray();
    }
}
