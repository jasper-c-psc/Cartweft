FROM node:22-bookworm-slim
WORKDIR /app
COPY package.json server.js assets.js traffic.js payments.js hk.js app.js github.js i18n.js profile.js index.html style.css shop.svg ./
RUN mkdir /data && chown node:node /data
USER node
ENV DB=/data/epress.sqlite HOST=0.0.0.0 PORT=3100
EXPOSE 3100
CMD ["node","server.js"]
