FROM node:22-alpine
WORKDIR /app
RUN mkdir -p /log/pusat && chown node:node /log/pusat
COPY *.mjs ./
COPY aturan ./aturan
USER node
CMD ["node", "pengumpul.mjs"]
