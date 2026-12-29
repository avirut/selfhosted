FROM rust:1.100.1-bookworm@sha256:ee8a3230f0354f37138a93947f3e75893448215e160623e125340aa2da114b1d AS build
WORKDIR /src
ADD --checksum=sha256:611d1992e5d2f3d1d4da30c0853e81c39726cce3cc41b231762d4837cbb2a222 https://codeload.github.com/second-light/Sidelight/tar.gz/f023035cd04d888a0f392ad4689469914ec7f706 /tmp/sidelight.tar.gz
RUN tar -xzf /tmp/sidelight.tar.gz --strip-components=1 && \
    file=apps/sidelight-server/src/catalog/manifest.rs && \
    grep -Fq 'ZipArchive::new(BufReader::new(Budget {' "$file" && \
    sed -i 's/ZipArchive::new(BufReader::new(Budget {/ZipArchive::new(BufReader::with_capacity(256, Budget {/' "$file"
RUN --mount=type=cache,target=/usr/local/cargo/registry,sharing=locked \
    --mount=type=cache,target=/usr/local/cargo/git,sharing=locked \
    --mount=type=cache,target=/src/target,sharing=locked \
    cargo build --locked --release -p sidelight-server && \
    install -Dm755 target/release/sidelight-server /out/sidelight-server

FROM ghcr.io/second-light/sidelight-server:1.5.0@sha256:b5af87ce7488227d13ab777d503bfe5114e09bdf4d1763d2cdae994783ba58b3
COPY --from=build /out/sidelight-server /usr/local/bin/sidelight-server
