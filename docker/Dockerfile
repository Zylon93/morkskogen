FROM node:22-alpine
RUN apk add --no-cache git
WORKDIR /app
COPY server.js ./
COPY public ./public
COPY docker/entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh
ENV PORT=8095
EXPOSE 8095
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://localhost:8095/health || exit 1
CMD ["/entrypoint.sh"]
