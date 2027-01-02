FROM node:22-alpine
WORKDIR /app
RUN mkdir -p /log/pusat && chown node:node /log/pusat
COPY *.mjs ./
COPY rules ./rules
USER node
CMD ["node", "collector.mjs"]
