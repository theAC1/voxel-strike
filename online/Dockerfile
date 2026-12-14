FROM node:22-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund
COPY relay.cjs voxel-strike.html ./
USER node
CMD ["node","relay.cjs"]
