# Reproducible Linux build environment for Nyx Launcher (deb, rpm, AppImage).
# AppImage takes GLib, GTK and WebKit from the build machine, so the base stays
# on the oldest supported Ubuntu LTS.
FROM ubuntu:22.04

ENV DEBIAN_FRONTEND=noninteractive

RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      ca-certificates \
      curl \
      git \
      unzip \
      xz-utils \
      pkg-config \
      libwebkit2gtk-4.1-dev \
      libappindicator3-dev \
      librsvg2-dev \
      patchelf \
      libxdo-dev \
      libasound2-dev \
      libssl-dev \
      build-essential \
      file \
      wget \
      xdg-utils \
      desktop-file-utils \
      binutils \
      rpm \
      rpm2cpio \
      cpio \
      zstd \
      libfuse2 \
      libgstreamer1.0-0 \
      libgstreamer-plugins-base1.0-0 \
      gstreamer1.0-plugins-base \
      gstreamer1.0-plugins-good \
      gstreamer1.0-plugins-bad \
      gstreamer1.0-libav \
      gstreamer1.0-gl \
      gstreamer1.0-pulseaudio \
      gstreamer1.0-alsa \
 && rm -rf /var/lib/apt/lists/*

ENV RUSTUP_HOME=/usr/local/rustup \
    CARGO_HOME=/usr/local/cargo \
    BUN_INSTALL=/usr/local/bun \
    PATH=/usr/local/cargo/bin:/usr/local/bun/bin:${PATH}

ARG RUST_VERSION=stable
RUN curl -fsSL https://sh.rustup.rs -o /tmp/rustup-init.sh \
 && sh /tmp/rustup-init.sh -y --no-modify-path --profile minimal \
    --default-toolchain "${RUST_VERSION}" \
 && rm /tmp/rustup-init.sh \
 && chmod -R a+rX "${RUSTUP_HOME}" "${CARGO_HOME}"

ARG BUN_VERSION=1.4.5
RUN curl -fsSL https://bun.sh/install | bash -s "bun-v${BUN_VERSION}" \
 && chmod -R a+rX "${BUN_INSTALL}"

RUN rustc --version && cargo --version && bun --version
