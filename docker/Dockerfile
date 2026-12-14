FROM node:22-alpine
WORKDIR /app
COPY server.js ./
COPY public ./public
ENV PORT=8095
EXPOSE 8095
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://localhost:8095/health || exit 1
CMD ["node", "server.js"]
