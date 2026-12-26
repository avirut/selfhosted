FROM docker.io/library/node:24-bookworm-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8 AS agents
WORKDIR /opt/solidcraft-agents
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

FROM ghcr.io/linuxserver/baseimage-selkies:ubuntunoble@sha256:7cab02f9222937ad1e704cd904534d69a2300b2406af466241817be0ce1d0493
ARG SOLIDCRAFT_VERSION=0.73.0
ARG SOLIDCRAFT_SHA256=6683a8f19fd084a6485124277a6a6af13ee96af40d94964ab72833eff989912c
LABEL org.opencontainers.image.version="${SOLIDCRAFT_VERSION}"
COPY --from=agents /usr/local/bin/node /usr/local/bin/node
COPY --from=agents /opt/solidcraft-agents /opt/solidcraft-agents
ENV PATH="/opt/solidcraft-agents/node_modules/.bin:${PATH}" \
    TITLE=SolidCraft \
    DISABLE_AUTOUPDATER=1
RUN curl --fail --silent --show-error --location --retry 3 \
      "https://github.com/tangency-labs/solidcraft/releases/download/v${SOLIDCRAFT_VERSION}/solidcraft-${SOLIDCRAFT_VERSION}-linux-x86_64.deb" \
      -o /tmp/solidcraft.deb \
    && echo "${SOLIDCRAFT_SHA256}  /tmp/solidcraft.deb" | sha256sum -c - \
    && apt-get update \
    && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends /tmp/solidcraft.deb xdg-desktop-portal xdg-desktop-portal-gtk \
    && rm -f /tmp/solidcraft.deb \
    && rm -rf /var/lib/apt/lists/*
COPY --chmod=0755 start-solidcraft /defaults/autostart

COPY --chmod=0644 policy.json /etc/solidcraft/policy.json
RUN chmod 0755 /etc/solidcraft
COPY --chmod=0755 mcp-bridge /usr/local/bin/solidcraft-mcp
