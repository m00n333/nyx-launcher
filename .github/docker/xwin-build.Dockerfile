# Reproducible Windows cross-build environment: cargo-xwin compiles against the
# MSVC CRT and Windows SDK, and makensis packs the installer. The SDK is
# downloaded once when the image is built so builds do not depend on Microsoft
# servers staying fast or on a CI cache surviving between releases.
FROM ubuntu:24.04

ENV DEBIAN_FRONTEND=noninteractive

# tauri-cli looks for an appindicator library on the build host even for a
# Windows target.
RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      ca-certificates \
      curl \
      git \
      unzip \
      xz-utils \
      build-essential \
      pkg-config \
      file \
      nsis \
      lld \
      llvm \
      clang \
      libayatana-appindicator3-dev \
      osslsigncode \
 && rm -rf /var/lib/apt/lists/*

ENV RUSTUP_HOME=/usr/local/rustup \
    CARGO_HOME=/usr/local/cargo \
    BUN_INSTALL=/usr/local/bun \
    XWIN_CACHE_DIR=/opt/xwin \
    PATH=/usr/local/cargo/bin:/usr/local/bun/bin:${PATH}

ARG RUST_VERSION=stable
RUN curl -fsSL https://sh.rustup.rs -o /tmp/rustup-init.sh \
 && sh /tmp/rustup-init.sh -y --no-modify-path --profile minimal \
    --default-toolchain "${RUST_VERSION}" \
    --target x86_64-pc-windows-msvc \
 && rm /tmp/rustup-init.sh \
 && chmod -R a+rX "${RUSTUP_HOME}" "${CARGO_HOME}"

ARG CARGO_XWIN_VERSION=0.18.4
ARG CARGO_XWIN_SHA256=35d05e10b12e0f8d56bf25a4bb77700c1369e7d8db63e82a09c2dcf536c6ed71
RUN curl -fsSL --retry 5 -o /tmp/cargo-xwin.tar.gz \
      "https://github.com/rust-cross/cargo-xwin/releases/download/v${CARGO_XWIN_VERSION}/cargo-xwin-v${CARGO_XWIN_VERSION}.x86_64-unknown-linux-musl.tar.gz" \
 && echo "${CARGO_XWIN_SHA256}  /tmp/cargo-xwin.tar.gz" | sha256sum -c - \
 && tar -xzf /tmp/cargo-xwin.tar.gz -C /usr/local/cargo/bin \
 && chmod a+rx /usr/local/cargo/bin/cargo-xwin \
 && rm /tmp/cargo-xwin.tar.gz

ARG BUN_VERSION=1.4.5
RUN curl -fsSL https://bun.sh/install | bash -s "bun-v${BUN_VERSION}" \
 && chmod -R a+rX "${BUN_INSTALL}"

# Trigger the one-time SDK/CRT download with a throwaway crate. XWIN_CACHE_DIR is
# writable so non-root builds can reuse the cache and create their own lockfiles.
RUN mkdir -p "${XWIN_CACHE_DIR}" \
 && rm -rf /tmp/warm \
 && cargo new --quiet /tmp/warm \
 && cd /tmp/warm \
 && cargo xwin build --release --target x86_64-pc-windows-msvc \
 && cd / \
 && rm -rf /tmp/warm /usr/local/cargo/registry /usr/local/cargo/git \
 && chmod -R a+rwX "${XWIN_CACHE_DIR}"

RUN rustc --version && cargo --version && cargo xwin --version && bun --version
