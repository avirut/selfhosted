FROM rust:1.100.1-bookworm@sha256:ee8a3230f0354f37138a93947f3e75893448215e160623e125340aa2da114b1d AS source
WORKDIR /src
ADD --checksum=sha256:2a105432b12704c8ff91288fcf6826ae7c34e4c4a6ff8934f1df3851eb844343 https://codeload.github.com/second-light/Sidelight/tar.gz/b7f820551e091c24b0692bccc38f613f051740d2 /tmp/sidelight.tar.gz
RUN tar -xzf /tmp/sidelight.tar.gz --strip-components=1 && \
    file=apps/sidelight-server/src/catalog/manifest.rs && \
    grep -Fq 'ZipArchive::new(BufReader::new(Budget {' "$file" && \
    sed -i 's/ZipArchive::new(BufReader::new(Budget {/ZipArchive::new(BufReader::with_capacity(256, Budget {/' "$file"
COPY transfer.patch /tmp/
RUN patch --batch --fuzz=0 -p1 < /tmp/transfer.patch

FROM ghcr.io/second-light/sidelight-web:1.6.2@sha256:8de5f2d61a9fb2211aae6e5555ed08aa6445d93ce216f0fe45746c19976b82ba AS web
COPY --from=source /src/apps/sidelight-web/public/api.js /src/apps/sidelight-web/public/app.js /srv/

FROM source AS build
RUN --mount=type=cache,target=/usr/local/cargo/registry,sharing=locked \
    --mount=type=cache,target=/usr/local/cargo/git,sharing=locked \
    --mount=type=cache,target=/src/target,sharing=locked \
    RUSTUP_TOOLCHAIN=1.100.1-x86_64-unknown-linux-gnu CARGO_NET_GIT_FETCH_WITH_CLI=true cargo build --locked --release -p sidelight-server -p sidelight-enroll && \
    install -Dm755 -t /out target/release/sidelight-server target/release/sidelight-enroll

FROM ghcr.io/second-light/sidelight-server:1.6.2@sha256:c1b3c75847c1509aea939cc9df4e34b0a61e7c846e65d427d8d788f578ae2a26 AS api
COPY --from=build /out/ /usr/local/bin/
