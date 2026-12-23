# Third-party components

Russian version: [THIRD-PARTY.ru.md](THIRD-PARTY.ru.md)

Nyx Launcher is distributed under [GPL-3.0-only](LICENSE). Below are the components
of third parties that end up in the build or are used to make it, together with their
licenses.

The lists were collected automatically:

- Rust: `cargo metadata --format-version 1` in `src-tauri`, the `license` field of each
  package (including transitive dependencies and build dependencies).
- JS: the project's `package.json` plus the `license` fields from `node_modules/*/package.json`.

The data is current as of the last update of this file. When dependencies change,
the lists must be rebuilt.

## Compatibility with GPL-3.0

We checked all direct and transitive dependencies.
**No licenses incompatible with GPL-3.0 were found.** Some cases are not obvious, so we
explain them:

- `MPL-2.0` (Rust: `cssparser`, `cssparser-macros`, `dtoa-short`, `option-ext`,
  `selectors`; npm: `lightningcss` and its platform packages). MPL 2.0
  explicitly lists GPL-3.0 as a compatible secondary license (section 3.3). Files under
  MPL stay under MPL.
- `Unicode-3.0` (18 crates of the ICU4X family) is a permissive Unicode license.
  The FSF recognizes it as compatible with the GPL.
- `CDLA-Permissive-2.0` (`webpki-roots`, `webpki-root-certs`) is a permissive
  license for data (root certificates). It puts no limits on distribution.
- `BSL-1.0` (`clipboard-win`, `error-code`, an option for `ryu`) is the Boost Software
  License. It is compatible with the GPL.
- `CC0-1.0` (`tiny-keccak`; an option for `dunce`) is a waiver of rights. It is compatible with the GPL.
- `CC-BY-4.0` (`caniuse-lite`) is a browser database. It is used only at
  build time (Browserslist) and does not end up in the shipped binary.
- For dual licenses like `MIT OR Apache-2.0` we use either the MIT or the
  Apache-2.0 option. Both are compatible with GPL-3.0 (Apache-2.0 is compatible with
  version 3 of the GPL specifically, not with version 2).

## Fonts

The bundled font in `src/assets/fonts/` is under the **SIL Open Font License 1.1**.
The full license text is in
[`src/assets/fonts/Cantarell-COPYING.txt`](src/assets/fonts/Cantarell-COPYING.txt):

| Font | Files | Copyright holder |
| --- | --- | --- |
| Cantarell | `Cantarell-VF.woff2` | Copyright (c) 2009--2019, The Cantarell Authors |

OFL 1.1 is compatible with the GPL: fonts are separate works. They are distributed
under their own license and do not make the program a derivative of them.

## Other resources

- The Nyx Launcher application icon, tray icon, alternate icons and favicon
  (`src-tauri/icons/`, `public/app-icons/`, `public/favicon.svg`) are project assets.
  Upstream Millida brand assets have been removed from the repository; see `TRADEMARK.md`.
  Upstream Millida brand assets are not covered by the GPL.
- Minecraft, Mojang/Microsoft resources, and CurseForge/Modrinth content
  are not distributed by the launcher. It only downloads them from the official sources
  to the user's machine.
- No vendored third-party source code and no bundled music tracks are present in this
  repository; the previously listed `src/vendor/mine3d`, `src/lib/qrcodegen.ts`,
  `public/fonts/` and `media/music/` paths no longer exist.

## Dependencies

Lists reflect the dependency graph resolved on the current build host; platform-specific
packages for other targets may differ.

### Rust (crates.io)

| License | Packages |
| --- | --- |
| `MIT OR Apache-2.0` | 270 |
| `MIT` | 132 |
| `Apache-2.0 OR MIT` | 59 |
| `Zlib OR Apache-2.0 OR MIT` | 20 |
| `Unicode-3.0` | 18 |
| `MIT/Apache-2.0` | 17 |
| `Apache-2.0 WITH LLVM-exception OR Apache-2.0 OR MIT` | 5 |
| `MIT OR Apache-2.0 OR Zlib` | 5 |
| `MPL-2.0` | 5 |
| `Unlicense OR MIT` | 5 |
| `Apache-2.0/MIT` | 4 |
| `ISC` | 4 |
| `Apache-2.0` | 3 |
| `Apache-2.0 OR ISC OR MIT` | 3 |
| `BSD-3-Clause` | 3 |
| `BSD-2-Clause OR Apache-2.0 OR MIT` | 2 |
| `BSD-3-Clause OR Apache-2.0` | 2 |
| `BSD-3-Clause OR MIT OR Apache-2.0` | 2 |
| `CC0-1.0 OR MIT-0 OR Apache-2.0` | 2 |
| `MIT OR Apache-2.0 OR LGPL-2.1-or-later` | 2 |
| `MIT OR Zlib OR Apache-2.0` | 2 |
| `Unlicense/MIT` | 2 |
| `Zlib` | 2 |
| `(Apache-2.0 OR MIT) AND BSD-3-Clause` | 1 |
| `(MIT OR Apache-2.0) AND Apache-2.0` | 1 |
| `(MIT OR Apache-2.0) AND Unicode-3.0` | 1 |
| `0BSD OR MIT OR Apache-2.0` | 1 |
| `Apache-2.0 / MIT` | 1 |
| `Apache-2.0 AND ISC` | 1 |
| `Apache-2.0 AND MIT` | 1 |
| `Apache-2.0 OR BSL-1.0` | 1 |
| `Apache-2.0 WITH LLVM-exception` | 1 |
| `BSD-3-Clause AND MIT` | 1 |
| `BSD-3-Clause/MIT` | 1 |
| `CDLA-Permissive-2.0` | 1 |

**Total: 581**

<details>
<summary>Full package list</summary>

**MIT OR Apache-2.0** (270)

- `aead 0.5.2`
- `aes 0.8.4`
- `android_system_properties 0.1.7`
- `anyhow 1.0.105`
- `async-broadcast 0.7.2`
- `async-compression 0.4.54`
- `async-recursion 1.2.0`
- `async-trait 0.1.92`
- `base64 0.21.7`
- `base64 0.22.1`
- `base64 0.23.1`
- `bitflags 2.13.2`
- `block-buffer 0.10.4`
- `block-buffer 0.12.3`
- `bumpalo 3.20.4`
- `camino 1.2.6`
- `cargo-platform 0.3.3`
- `cc 1.15.0`
- `cfg-expr 0.20.11`
- `cfg-if 1.0.5`
- `chacha20 0.10.2`
- `cipher 0.4.4`
- `compression-codecs 0.4.49`
- `compression-core 0.4.34`
- `cookie 0.18.4`
- `core-foundation 0.10.1`
- `core-foundation-sys 0.8.7`
- `core-graphics 0.25.0`
- `core-graphics-types 0.2.0`
- `cpufeatures 0.2.17`
- `cpufeatures 0.3.2`
- `crc32fast 1.5.6`
- `critical-section 1.2.0`
- `crossbeam-channel 0.5.17`
- `crossbeam-epoch 0.9.21`
- `crossbeam-utils 0.8.23`
- `crypto-common 0.1.7`
- `crypto-common 0.2.2`
- `ctr 0.9.2`
- `deranged 0.5.9`
- `digest 0.10.7`
- `digest 0.11.3`
- `dirs 4.0.0`
- `dirs 6.0.0`
- `dirs 7.0.0`
- `dirs-sys 0.3.7`
- `dirs-sys 0.5.0`
- `displaydoc 0.2.7`
- `dtoa 1.0.11`
- `dyn-clone 1.0.20`
- `either 1.19.0`
- `embed_plist 1.2.2`
- `enumflags2 0.7.12`
- `enumflags2_derive 0.7.12`
- `erased-serde 0.4.12`
- `errno 0.3.15`
- `fdeflate 0.3.7`
- `field-offset 0.3.7`
- `find-msvc-tools 0.1.18`
- `flate2 1.1.11`
- `form_urlencoded 1.2.3`
- `futures 0.3.34`
- `futures-channel 0.3.34`
- `futures-core 0.3.34`
- `futures-executor 0.3.34`
- `futures-io 0.3.34`
- `futures-macro 0.3.34`
- `futures-sink 0.3.34`
- `futures-task 0.3.34`
- `futures-util 0.3.34`
- `getrandom 0.2.17`
- `getrandom 0.3.4`
- `getrandom 0.4.4`
- `glob 0.3.4`
- `hashbrown 0.12.3`
- `hashbrown 0.17.2`
- `heck 0.5.0`
- `hermit-abi 0.5.3`
- `hex 0.4.3`
- `hickory-net 0.26.4`
- `hickory-proto 0.26.4`
- `hickory-resolver 0.26.4`
- `hkdf 0.12.4`
- `hmac 0.12.1`
- `html5ever 0.40.1`
- `http 1.6.0`
- `httparse 1.10.1`
- `hybrid-array 0.4.16`
- `idna 1.1.0`
- `image 0.25.10`
- `image-webp 0.2.5`
- `inout 0.1.4`
- `ipconfig 0.3.5`
- `ipnet 2.12.3`
- `itoa 1.0.19`
- `jni 0.22.5`
- `jni-macros 0.22.5`
- `jni-sys 0.3.1`
- `jni-sys 0.4.1`
- `jni-sys-macros 0.4.1`
- `js-sys 0.3.107`
- `jsonptr 0.8.2`
- `keyboard-types 0.8.3`
- `libc 0.2.192`
- `lock_api 0.4.14`
- `log 0.4.35`
- `markup5ever 0.40.0`
- `md-5 0.10.6`
- `mime 0.3.18`
- `ndk 0.9.0`
- `ndk-context 0.1.1`
- `ndk-sys 0.6.0+11769913`
- `num-conv 0.2.2`
- `num-traits 0.2.19`
- `once_cell 1.21.4`
- `opaque-debug 0.3.1`
- `openssl-probe 0.2.2`
- `ordered-stream 0.2.0`
- `parking_lot 0.12.5`
- `parking_lot_core 0.9.12`
- `percent-encoding 2.3.2`
- `piper 0.2.5`
- `pkg-config 0.3.34`
- `png 0.18.1`
- `powerfmt 0.2.1`
- `ppv-lite86 0.2.21`
- `prefix-trie 0.10.2`
- `proc-macro-crate 3.5.0`
- `proc-macro2 1.0.107`
- `quinn 0.11.12`
- `quinn-proto 0.11.19`
- `quinn-udp 0.5.16`
- `quote 1.0.47`
- `rand 0.10.5`
- `rand 0.9.5`
- `rand_chacha 0.9.0`
- `rand_core 0.10.1`
- `rand_core 0.6.4`
- `rand_core 0.9.5`
- `rand_pcg 0.10.3`
- `regex 1.13.2`
- `regex-automata 0.4.19`
- `regex-syntax 0.8.12`
- `reqwest 0.12.28`
- `reqwest 0.13.5`
- `resolv-conf 0.7.6`
- `rustc_version 0.4.1`
- `rustls-pki-types 1.16.0`
- `rustversion 1.0.23`
- `scopeguard 1.2.0`
- `security-framework 3.7.0`
- `security-framework-sys 2.17.0`
- `semver 1.0.28`
- `serde 1.0.230`
- `serde-untagged 0.1.9`
- `serde_core 1.0.230`
- `serde_derive 1.0.230`
- `serde_derive_internals 0.29.1`
- `serde_json 1.0.157`
- `serde_repr 0.1.21`
- `serde_spanned 1.1.3`
- `serde_with 3.25.0`
- `serde_with_macros 3.25.0`
- `serialize-to-javascript 0.1.2`
- `serialize-to-javascript-impl 0.1.2`
- `servo_arc 0.5.0`
- `sha1 0.10.7`
- `sha2 0.10.9`
- `sha2 0.11.3`
- `shlex 2.0.1`
- `signal-hook-registry 1.4.9`
- `simdutf8 0.1.5`
- `siphasher 1.0.5`
- `smallvec 1.16.7`
- `socket2 0.6.7`
- `stable_deref_trait 1.2.1`
- `string_cache 0.11.0`
- `string_cache_codegen 0.11.2`
- `swift-rs 1.0.9`
- `syn 2.0.119`
- `syn 3.0.10`
- `system-configuration 0.8.0`
- `system-configuration-sys 0.6.0`
- `system-deps 7.0.8`
- `system-deps 9.0.1`
- `tao-macros 0.1.4`
- `tempfile 3.27.0`
- `tendril 0.5.1`
- `thiserror 1.0.69`
- `thiserror 2.0.21`
- `thiserror-impl 1.0.69`
- `thiserror-impl 2.0.21`
- `time 0.3.55`
- `time-core 0.1.9`
- `time-macros 0.2.32`
- `tokio-rustls 0.26.6`
- `toml 0.9.12+spec-1.1.0`
- `toml 1.2.3+spec-1.1.0`
- `toml_datetime 0.7.5+spec-1.1.0`
- `toml_datetime 1.1.3+spec-1.1.0`
- `toml_edit 0.25.22+spec-1.1.0`
- `toml_parser 1.1.7+spec-1.1.0`
- `toml_writer 1.2.0+spec-1.1.0`
- `tray-icon 0.27.0`
- `typed-path 0.13.0`
- `typeid 1.0.3`
- `typenum 1.20.1`
- `unicase 2.10.0`
- `unicode-segmentation 1.14.0`
- `universal-hash 0.5.1`
- `url 2.5.9`
- `wasm-bindgen 0.2.130`
- `wasm-bindgen-futures 0.4.80`
- `wasm-bindgen-macro 0.2.130`
- `wasm-bindgen-macro-support 0.2.130`
- `wasm-bindgen-shared 0.2.130`
- `wasm-streams 0.4.2`
- `wasm-streams 0.5.0`
- `web-sys 0.3.107`
- `web-time 1.1.0`
- `web_atoms 0.3.0`
- `widestring 1.2.1`
- `windows 0.57.0`
- `windows 0.62.2`
- `windows-collections 0.3.2`
- `windows-core 0.57.0`
- `windows-core 0.62.2`
- `windows-future 0.3.2`
- `windows-implement 0.57.0`
- `windows-implement 0.60.2`
- `windows-interface 0.57.0`
- `windows-interface 0.59.3`
- `windows-link 0.1.3`
- `windows-link 0.100.0`
- `windows-link 0.101.0`
- `windows-link 0.2.1`
- `windows-numerics 0.3.1`
- `windows-registry 0.101.0`
- `windows-registry 0.5.3`
- `windows-result 0.1.2`
- `windows-result 0.101.0`
- `windows-result 0.3.4`
- `windows-result 0.4.1`
- `windows-strings 0.101.0`
- `windows-strings 0.4.2`
- `windows-strings 0.5.1`
- `windows-sys 0.101.0`
- `windows-sys 0.45.0`
- `windows-sys 0.52.0`
- `windows-sys 0.59.0`
- `windows-sys 0.61.2`
- `windows-targets 0.42.2`
- `windows-targets 0.52.6`
- `windows-threading 0.2.1`
- `windows-version 0.1.7`
- `windows_aarch64_gnullvm 0.42.2`
- `windows_aarch64_gnullvm 0.52.6`
- `windows_aarch64_msvc 0.42.2`
- `windows_aarch64_msvc 0.52.6`
- `windows_i686_gnu 0.42.2`
- `windows_i686_gnu 0.52.6`
- `windows_i686_gnullvm 0.52.6`
- `windows_i686_msvc 0.42.2`
- `windows_i686_msvc 0.52.6`
- `windows_x86_64_gnu 0.42.2`
- `windows_x86_64_gnu 0.52.6`
- `windows_x86_64_gnullvm 0.42.2`
- `windows_x86_64_gnullvm 0.52.6`
- `windows_x86_64_msvc 0.42.2`
- `windows_x86_64_msvc 0.52.6`

**MIT** (132)

- `ashpd 0.11.1`
- `atk 0.19.0`
- `atk-sys 0.19.0`
- `auto-launch 0.5.0`
- `block2 0.6.2`
- `bytes 1.12.2`
- `cairo-rs 0.22.11`
- `cairo-sys-rs 0.22.9`
- `cargo_metadata 0.23.1`
- `cfb 0.14.0`
- `cfg_aliases 0.2.2`
- `combine 4.6.10`
- `darling 0.24.1`
- `darling_core 0.24.1`
- `darling_macro 0.24.1`
- `data-encoding 2.11.1`
- `derive_more 2.1.1`
- `derive_more-impl 2.1.1`
- `dlib 0.5.3`
- `dlopen2 0.8.2`
- `dlopen2_derive 0.4.3`
- `dom_query 0.30.0`
- `embed-resource 3.0.12`
- `endi 1.1.1`
- `gdk 0.19.0`
- `gdk-pixbuf 0.22.11`
- `gdk-pixbuf-sys 0.22.9`
- `gdk-sys 0.19.0`
- `gdkwayland-sys 0.19.0`
- `gdkx11 0.19.0`
- `gdkx11-sys 0.19.0`
- `generic-array 0.14.7`
- `gio 0.22.11`
- `gio-sys 0.22.11`
- `glib 0.22.11`
- `glib-macros 0.22.11`
- `glib-sys 0.22.11`
- `gobject-sys 0.22.9`
- `gtk 0.19.0`
- `gtk-sys 0.19.0`
- `gtk3-macros 0.19.0`
- `h2 0.4.21`
- `http-body 1.1.0`
- `http-body-util 0.1.5`
- `http-range 0.1.7`
- `hyper 1.13.1`
- `hyper-util 0.1.22`
- `ico 0.6.0`
- `infer 0.22.0`
- `is-docker 0.2.0`
- `is-wsl 0.4.0`
- `javascriptcore-rs 2.1.0`
- `javascriptcore-rs-sys 2.1.0`
- `libredox 0.1.25`
- `memoffset 0.9.1`
- `mime_guess 2.0.5`
- `mio 1.2.6`
- `new_debug_unreachable 1.0.6`
- `nix 0.32.0`
- `objc2 0.6.5`
- `objc2-encode 4.1.0`
- `objc2-foundation 0.3.2`
- `open 5.4.5`
- `pango 0.22.9`
- `pango-sys 0.22.11`
- `phf 0.14.0`
- `phf_codegen 0.14.0`
- `phf_generator 0.14.0`
- `phf_macros 0.14.0`
- `phf_shared 0.14.0`
- `plist 1.10.5`
- `precomputed-hash 0.1.1`
- `quick-xml 0.41.0`
- `quick-xml 0.42.0`
- `redox_syscall 0.5.18`
- `redox_users 0.4.6`
- `redox_users 0.5.3`
- `rfd 0.15.4`
- `schannel 0.1.31`
- `schemars 0.8.22`
- `schemars_derive 0.8.22`
- `simd-adler32 0.3.10`
- `slab 0.4.12`
- `soup3 0.9.0`
- `soup3-sys 0.9.0`
- `strsim 0.11.1`
- `synstructure 0.14.0`
- `sysinfo 0.33.1`
- `tauri-winres 0.3.7`
- `tokio 1.54.2`
- `tokio-macros 2.7.2`
- `tokio-util 0.7.20`
- `tower 0.5.3`
- `tower-http 0.6.11`
- `tower-layer 0.3.3`
- `tower-service 0.3.3`
- `tracing 0.1.45`
- `tracing-attributes 0.1.32`
- `tracing-core 0.1.37`
- `try-lock 0.2.5`
- `uds_windows 1.2.1`
- `urlencoding 2.1.3`
- `urlpattern 0.6.0`
- `version-compare 0.2.2`
- `vswhom 0.1.0`
- `vswhom-sys 0.1.3`
- `want 0.3.2`
- `wayland-backend 0.3.17`
- `wayland-client 0.31.15`
- `wayland-protocols 0.32.13`
- `wayland-scanner 0.31.11`
- `wayland-sys 0.31.11`
- `webkit2gtk 3.1.0`
- `webkit2gtk-sys 3.1.0`
- `webview2-com 0.39.1`
- `webview2-com-macros 0.8.1`
- `webview2-com-sys 0.39.1`
- `winnow 0.7.15`
- `winnow 1.0.5`
- `winreg 0.10.1`
- `winreg 0.56.0`
- `x11 2.21.0`
- `x11-dl 2.21.0`
- `zbus 5.19.0`
- `zbus_macros 5.19.0`
- `zbus_names 4.3.5`
- `zcheapstr 1.4.0`
- `zip 9.10.0`
- `zmij 1.0.23`
- `zvariant 5.15.1`
- `zvariant_derive 5.15.1`
- `zvariant_utils 4.2.0`

**Apache-2.0 OR MIT** (59)

- `aes-gcm 0.10.3`
- `async-channel 2.5.0`
- `async-executor 1.14.1`
- `async-fs 2.3.0`
- `async-io 2.7.0`
- `async-lock 3.5.0`
- `async-net 2.0.0`
- `async-process 2.6.0`
- `async-signal 0.2.15`
- `async-task 4.8.0`
- `atomic-waker 1.1.2`
- `autocfg 1.5.2`
- `bit-set 0.11.1`
- `bit-vec 0.10.2`
- `blocking 1.7.0`
- `cargo_toml 1.0.1`
- `concurrent-queue 2.5.0`
- `const-oid 0.10.3`
- `ctor 1.0.15`
- `equivalent 1.0.3`
- `event-listener 5.4.2`
- `event-listener-strategy 0.5.4`
- `fastrand 2.5.0`
- `futures-lite 2.7.0`
- `ghash 0.5.1`
- `idna_adapter 1.2.2`
- `indexmap 1.9.3`
- `indexmap 2.15.0`
- `libappindicator 0.10.0`
- `libappindicator-sys 0.10.0`
- `link-section 0.19.5`
- `muda 0.22.3`
- `multiversion_no_op 1.0.0`
- `ntapi 0.4.3`
- `parking 2.2.1`
- `pin-project-lite 0.2.19`
- `polling 3.12.0`
- `polyval 0.6.2`
- `portable-atomic 1.15.0`
- `rustc-hash 2.1.5`
- `simd_cesu8 1.2.1`
- `tauri 2.13.1`
- `tauri-build 2.8.1`
- `tauri-codegen 2.8.1`
- `tauri-macros 2.8.1`
- `tauri-plugin 2.8.1`
- `tauri-plugin-autostart 2.5.1`
- `tauri-plugin-opener 2.7.3`
- `tauri-plugin-single-instance 2.5.5`
- `tauri-runtime 2.13.1`
- `tauri-runtime-wry 2.14.0`
- `tauri-utils 2.11.1`
- `utf8_iter 1.1.0`
- `utf_types 1.0.0`
- `uuid 1.29.3`
- `window-vibrancy 0.8.1`
- `wry 0.58.2`
- `zeroize 1.9.2`
- `zeroize_derive 1.5.0`

**Zlib OR Apache-2.0 OR MIT** (20)

- `bytemuck 1.25.2`
- `dispatch2 0.3.1`
- `objc2-app-kit 0.3.2`
- `objc2-cloud-kit 0.3.2`
- `objc2-core-data 0.3.2`
- `objc2-core-foundation 0.3.2`
- `objc2-core-graphics 0.3.2`
- `objc2-core-image 0.3.2`
- `objc2-core-location 0.3.2`
- `objc2-core-services 0.3.2`
- `objc2-core-text 0.3.2`
- `objc2-exception-helper 0.1.1`
- `objc2-io-surface 0.3.2`
- `objc2-quartz-core 0.3.2`
- `objc2-security 0.3.2`
- `objc2-service-management 0.3.2`
- `objc2-ui-kit 0.3.2`
- `objc2-user-notifications 0.3.2`
- `objc2-web-kit 0.3.2`
- `tinyvec 1.13.3`

**Unicode-3.0** (18)

- `icu_collections 2.4.0`
- `icu_locale_core 2.4.0`
- `icu_normalizer 2.4.0`
- `icu_normalizer_data 2.4.0`
- `icu_properties 2.4.0`
- `icu_properties_data 2.4.0`
- `icu_provider 2.4.0`
- `litemap 0.8.3`
- `potential_utf 0.1.6`
- `tinystr 0.8.5`
- `writeable 0.6.4`
- `yoke 0.8.4`
- `yoke-derive 0.8.4`
- `zerofrom 0.1.8`
- `zerofrom-derive 0.1.8`
- `zerotrie 0.2.5`
- `zerovec 0.11.9`
- `zerovec-derive 0.11.7`

**MIT/Apache-2.0** (17)

- `array-const-fn-init 0.1.1`
- `core_detect 1.0.0`
- `downcast-rs 1.2.1`
- `foreign-types 0.5.0`
- `foreign-types-macros 0.2.4`
- `foreign-types-shared 0.3.1`
- `ident_case 1.0.1`
- `jni 0.21.1`
- `json-patch 5.0.0`
- `quick-error 2.0.1`
- `scoped-tls 1.0.1`
- `serde_urlencoded 0.7.1`
- `tagptr 0.2.0`
- `version_check 0.9.5`
- `winapi 0.3.9`
- `winapi-i686-pc-windows-gnu 0.4.0`
- `winapi-x86_64-pc-windows-gnu 0.4.0`

**Apache-2.0 WITH LLVM-exception OR Apache-2.0 OR MIT** (5)

- `linux-raw-sys 0.12.1`
- `rustix 1.1.6`
- `wasi 0.11.1+wasi-snapshot-preview1`
- `wasip2 1.0.4+wasi-0.2.12`
- `wit-bindgen 0.57.1`

**MIT OR Apache-2.0 OR Zlib** (5)

- `lru-slab 0.1.3`
- `raw-window-handle 0.6.2`
- `static_vcruntime 3.0.0`
- `zune-core 0.5.5`
- `zune-jpeg 0.5.17`

**MPL-2.0** (5)

- `cssparser 0.38.0`
- `cssparser-macros 0.7.1`
- `dtoa-short 0.3.5`
- `option-ext 0.2.0`
- `selectors 0.41.0`

**Unlicense OR MIT** (5)

- `aho-corasick 1.1.5`
- `byteorder 1.5.1`
- `byteorder-lite 0.1.0`
- `memchr 2.8.4`
- `winapi-util 0.1.11`

**Apache-2.0/MIT** (4)

- `cesu8 1.1.0`
- `dbus 0.9.12`
- `libdbus-sys 0.2.7`
- `pollster 0.4.0`

**ISC** (4)

- `libloading 0.8.9`
- `libloading 0.9.1`
- `rustls-webpki 0.103.17`
- `untrusted 0.9.0`

**Apache-2.0** (3)

- `sync_wrapper 1.0.3`
- `tao 0.38.0`
- `zopfli 0.8.4`

**Apache-2.0 OR ISC OR MIT** (3)

- `hyper-rustls 0.27.11`
- `rustls 0.23.49`
- `rustls-native-certs 0.8.5`

**BSD-3-Clause** (3)

- `alloc-no-stdlib 3.0.0`
- `alloc-stdlib 0.3.0`
- `subtle 2.6.1`

**BSD-2-Clause OR Apache-2.0 OR MIT** (2)

- `zerocopy 0.8.66`
- `zerocopy-derive 0.8.66`

**BSD-3-Clause OR Apache-2.0** (2)

- `moxcms 0.8.2`
- `pxfm 0.2.2`

**BSD-3-Clause OR MIT OR Apache-2.0** (2)

- `num_enum 0.7.6`
- `num_enum_derive 0.7.6`

**CC0-1.0 OR MIT-0 OR Apache-2.0** (2)

- `constant_time_eq 0.6.2`
- `dunce 1.0.5`

**MIT OR Apache-2.0 OR LGPL-2.1-or-later** (2)

- `r-efi 5.3.0`
- `r-efi 7.2.0`

**MIT OR Zlib OR Apache-2.0** (2)

- `miniz_oxide 0.8.9`
- `miniz_oxide 0.9.1`

**Unlicense/MIT** (2)

- `same-file 1.0.6`
- `walkdir 2.5.1`

**Zlib** (2)

- `foldhash 0.2.0`
- `zlib-rs 0.6.10`

**(Apache-2.0 OR MIT) AND BSD-3-Clause** (1)

- `encoding_rs 0.8.44`

**(MIT OR Apache-2.0) AND Apache-2.0** (1)

- `moka 0.12.16`

**(MIT OR Apache-2.0) AND Unicode-3.0** (1)

- `unicode-ident 1.0.27`

**0BSD OR MIT OR Apache-2.0** (1)

- `adler2 2.0.1`

**Apache-2.0 / MIT** (1)

- `fnv 1.0.7`

**Apache-2.0 AND ISC** (1)

- `ring 0.17.14`

**Apache-2.0 AND MIT** (1)

- `dpi 0.1.2`

**Apache-2.0 OR BSL-1.0** (1)

- `ryu 1.0.23`

**Apache-2.0 WITH LLVM-exception** (1)

- `target-lexicon 0.13.5`

**BSD-3-Clause AND MIT** (1)

- `brotli 9.1.6`

**BSD-3-Clause/MIT** (1)

- `brotli-decompressor 6.4.2`

**CDLA-Permissive-2.0** (1)

- `webpki-roots 1.0.12`

</details>

### JavaScript / TypeScript (npm, installed via bun)

| License | Packages |
| --- | --- |
| `MIT` | 63 |
| `ISC` | 5 |
| `Apache-2.0 OR MIT` | 4 |
| `Apache-2.0` | 3 |
| `MPL-2.0` | 3 |
| `0BSD` | 1 |
| `BSD-3-Clause` | 1 |
| `CC-BY-4.0` | 1 |

**Total: 81**

<details>
<summary>Full package list</summary>

**MIT** (63)

- `@babel/code-frame 7.29.7`
- `@babel/compat-data 7.29.7`
- `@babel/core 7.29.7`
- `@babel/generator 7.29.7`
- `@babel/helper-compilation-targets 7.29.7`
- `@babel/helper-globals 7.29.7`
- `@babel/helper-module-imports 7.29.7`
- `@babel/helper-module-transforms 7.29.7`
- `@babel/helper-plugin-utils 7.29.7`
- `@babel/helper-string-parser 7.29.7`
- `@babel/helper-validator-identifier 7.29.7`
- `@babel/helper-validator-option 7.29.7`
- `@babel/helpers 7.29.7`
- `@babel/parser 7.29.7`
- `@babel/plugin-transform-react-jsx-self 7.29.7`
- `@babel/plugin-transform-react-jsx-source 7.29.7`
- `@babel/template 7.29.7`
- `@babel/traverse 7.29.7`
- `@babel/types 7.29.7`
- `@jridgewell/gen-mapping 0.3.13`
- `@jridgewell/remapping 2.3.5`
- `@jridgewell/resolve-uri 3.1.2`
- `@jridgewell/sourcemap-codec 1.5.5`
- `@jridgewell/trace-mapping 0.3.31`
- `@oxc-project/types 0.139.0`
- `@rolldown/binding-linux-x64-gnu 1.1.8`
- `@rolldown/binding-linux-x64-musl 1.1.8`
- `@rolldown/pluginutils 1.0.0-rc.3`
- `@rolldown/pluginutils 1.0.1`
- `@types/babel__core 7.20.5`
- `@types/babel__generator 7.27.0`
- `@types/babel__template 7.4.4`
- `@types/babel__traverse 7.28.0`
- `@types/bun 1.3.14`
- `@types/node 26.1.2`
- `@types/react 19.2.17`
- `@types/react-dom 19.2.3`
- `@vitejs/plugin-react 5.2.0`
- `browserslist 4.28.7`
- `bun-types 1.3.14`
- `convert-source-map 2.0.0`
- `csstype 3.2.3`
- `debug 4.4.3`
- `escalade 3.2.0`
- `fdir 6.5.0`
- `gensync 1.0.0-beta.2`
- `js-tokens 4.0.0`
- `jsesc 3.1.0`
- `json5 2.2.3`
- `ms 2.1.3`
- `nanoid 3.3.18`
- `node-releases 2.0.51`
- `picomatch 4.0.5`
- `postcss 8.5.25`
- `react 19.2.8`
- `react-dom 19.2.8`
- `react-refresh 0.18.0`
- `rolldown 1.1.8`
- `scheduler 0.27.0`
- `tinyglobby 0.2.17`
- `undici-types 8.3.0`
- `update-browserslist-db 1.2.3`
- `vite 8.1.7`

**ISC** (5)

- `electron-to-chromium 1.5.396`
- `lru-cache 5.1.1`
- `picocolors 1.1.1`
- `semver 6.3.2`
- `yallist 3.1.1`

**Apache-2.0 OR MIT** (4)

- `@tauri-apps/api 2.11.1`
- `@tauri-apps/cli 2.11.4`
- `@tauri-apps/cli-linux-x64-gnu 2.11.4`
- `@tauri-apps/cli-linux-x64-musl 2.11.4`

**Apache-2.0** (3)

- `baseline-browser-mapping 2.11.3`
- `detect-libc 2.1.2`
- `typescript 5.9.3`

**MPL-2.0** (3)

- `lightningcss 1.33.0`
- `lightningcss-linux-x64-gnu 1.33.0`
- `lightningcss-linux-x64-musl 1.33.0`

**0BSD** (1)

- `tslib 2.8.1`

**BSD-3-Clause** (1)

- `source-map-js 1.2.2`

**CC-BY-4.0** (1)

- `caniuse-lite 1.0.30001806`

</details>
