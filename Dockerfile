FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY dist/ ./dist/
# The server binds localhost by default; inside a container it must bind the
# container interface for published ports to reach it.
ENV MCP_BIND_HOST=0.0.0.0
EXPOSE 3100
CMD ["node", "dist/index.js", "--http"]
