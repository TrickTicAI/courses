FROM node:26.13.1-bookworm-slim AS codecs
COPY docker/ffmpeg.sh /tmp/build-codecs.sh
RUN sh /tmp/build-codecs.sh

FROM node:26.13.1-bookworm-slim AS build
COPY --from=codecs /out/ffmpeg /out/ffprobe /usr/local/bin/
COPY --from=codecs /out/libx264.so.* /usr/local/lib/
RUN ldconfig
WORKDIR /src
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm install -g pnpm@12.23.0
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
RUN pnpm fetch --frozen-lockfile
COPY . .
RUN pnpm install --prefer-offline --frozen-lockfile && pnpm build

FROM node:26.13.1-bookworm-slim AS app
COPY --from=codecs /out/notices /usr/share/doc/courses-codecs/
COPY --from=codecs /out/ffmpeg /out/ffprobe /usr/local/bin/
COPY --from=codecs /out/libx264.so.* /usr/local/lib/
RUN ldconfig && install -d -o node -g node -m 700 /var/lib/courses/media
ENV COURSES_MEDIA_DIR=/var/lib/courses/media
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000
WORKDIR /srv
COPY --from=build --chown=node:node /src/apps/web/.next/standalone ./
COPY --from=build /src/apps/web/.next/static ./apps/web/.next/static
COPY --from=build /src/installer/VERSION ./installer/VERSION
COPY --from=build /src/drizzle ./drizzle
COPY --from=build /src/scripts/socket-peer.cjs ./socket-peer.cjs
USER node
EXPOSE 3000
CMD ["node","--require","./socket-peer.cjs","apps/web/server.js"]
