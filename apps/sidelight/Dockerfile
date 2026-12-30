FROM rust:1.100.1-bookworm@sha256:ee8a3230f0354f37138a93947f3e75893448215e160623e125340aa2da114b1d AS source
WORKDIR /src
ADD --checksum=sha256:611d1992e5d2f3d1d4da30c0853e81c39726cce3cc41b231762d4837cbb2a222 https://codeload.github.com/second-light/Sidelight/tar.gz/f023035cd04d888a0f392ad4689469914ec7f706 /tmp/sidelight.tar.gz
RUN tar -xzf /tmp/sidelight.tar.gz --strip-components=1 && \
    file=apps/sidelight-server/src/catalog/manifest.rs && \
    grep -Fq 'ZipArchive::new(BufReader::new(Budget {' "$file" && \
    sed -i 's/ZipArchive::new(BufReader::new(Budget {/ZipArchive::new(BufReader::with_capacity(256, Budget {/' "$file"
COPY transfer.patch /tmp/
RUN patch --batch --fuzz=0 -p1 < /tmp/transfer.patch

FROM ghcr.io/second-light/sidelight-web:1.5.0@sha256:4b230970676f8f7b2fcb1f4013d35b5f7ba416c9c4a5baf2e646fd963214c9bb AS web
COPY --from=source /src/apps/sidelight-web/public/api.js /src/apps/sidelight-web/public/app.js /srv/

FROM source AS build
RUN --mount=type=cache,target=/usr/local/cargo/registry,sharing=locked \
    --mount=type=cache,target=/usr/local/cargo/git,sharing=locked \
    --mount=type=cache,target=/src/target,sharing=locked \
    cargo build --locked --release -p sidelight-server -p sidelight-enroll && \
    install -Dm755 -t /out target/release/sidelight-server target/release/sidelight-enroll

FROM ghcr.io/second-light/sidelight-server:1.5.0@sha256:b5af87ce7488227d13ab777d503bfe5114e09bdf4d1763d2cdae994783ba58b3 AS api
COPY --from=build /out/ /usr/local/bin/
