# ---------- stage 1: build the React/TS frontend ----------
FROM node:20-slim AS web
WORKDIR /web
COPY web/package.json web/.npmrc ./
RUN npm install --no-audit --no-fund
COPY web/ ./
RUN npm run build

# ---------- stage 2: build the Go binary (embeds web/dist) ----------
# registry.k8s.io image blobs are blocked on this network; Go modules come via
# goproxy.cn, base images via Docker Hub. See cluster/README.md.
FROM golang:1.22-alpine AS build
ENV GOPROXY=https://goproxy.cn,https://proxy.golang.org,direct \
    GOSUMDB=off \
    CGO_ENABLED=0 \
    GOOS=linux \
    GOARCH=amd64
WORKDIR /src
COPY . .
COPY --from=web /web/dist ./web/dist
RUN go mod tidy
RUN go build -trimpath -ldflags="-s -w" -o /out/coredns-ui .

# ---------- stage 3: minimal runtime ----------
FROM alpine:3.19
RUN apk add --no-cache ca-certificates tzdata && adduser -D -u 10001 app
COPY --from=build /out/coredns-ui /usr/local/bin/coredns-ui
USER 10001
EXPOSE 8080
ENTRYPOINT ["/usr/local/bin/coredns-ui"]
