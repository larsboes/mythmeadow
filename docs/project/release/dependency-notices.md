# Dependency notices

The audit covers all 106 resolved package entries in `bun.lock` at Git blob `86d1e46f378193bad20480dc98a6795631d3370a`. Registry declarations were checked against the exact locked release or fork. The inventory includes optional native bindings and development packages. Actual release contents determine which obligations apply. The hosting changes add a local patch to the same pinned Shallot revision. Package resolutions and declarations from this inventory still apply. [Release decisions](decisions.md)

- The package declarations are MIT (65), Apache-2.0 (26), BSD-3-Clause (2), MPL-2.0 (12), and ISC (1). Preserve distributed text and notices, including Playwright's ThirdPartyNotices, TypeScript's NOTICE, Vite's bundled license and Rolldown's THIRD-PARTY-LICENSE where included. Lightning CSS and its native bindings are MPL-2.0. If shipping the executable form, provide the covered source and tell recipients how to obtain it. [Mozilla MPL 2.0](https://www.mozilla.org/en-US/MPL/2.0/)
- The Shallot fork has its root MIT license and separate third-party notices. Its Git package includes example and fixture files beyond Fablefurrow's imports, with different content terms. The Project Utopia example loop matches the creator's CC0 release. The Cesium Milk Truck fixture has a separate trademark notice. Inspect each package file shipped in the final image. [Pinned fork](https://github.com/larsboes/shallot/tree/d3db96c4a3eacb96ba9d80cc9d3d755b8a43bc9d) · [Project Utopia](https://opengameart.org/content/project-utopia-seamless-loop)
- TypeGPU Kit includes SIL OFL 1.1 Inter Display SemiBold font material. The browser uses its WebGPU subpath. The container retains the production dependency tree, so inspect the image and retain the font terms for a distributed copy. [TypeGPU Kit package](https://registry.npmjs.org/@typegpu%2Fkit/0.1.1)
- The pinned Bun container's Linux amd64 manifest is `sha256:7c8e62d7fb0b0b5178cc4396ed24f026591ddbff6ce654ff1022acf195bb581b`. Its base image audit found 80 Debian packages and 78 individual copyright files, with shared GCC copyright material. Bun lists LGPL components, including statically linked JavaScriptCore. Verify corresponding source and any relinking obligations for the exact distributed binary and keep the Debian notices and source records. An image release still needs a file inventory and notices for the final artifact and architectures. [Pinned Dockerfile](https://github.com/larsboes/mythmeadow/blob/acf4d23/Dockerfile) · [Bun license](https://github.com/oven-sh/bun/blob/a7733435cf40429e3b35c36072769df2052b80f1/LICENSE.md)

## Browser delivery · 2026-12-02

The local production server at `b7b63cc` served all 54 Vite outputs with matching SHA-256 digests across 29,581,584 unencoded bytes. A second build with Vite’s license report produced byte-identical browser files plus the audit report. The report lists six packages. `@dylanebert/shallot`, `@typegpu/kit`, `tinyest`, `typed-binary`, and `typegpu` declare MIT. `tsover-runtime` declares Apache-2.0. The regular server had no standalone notice or font in its output set. The files contained no CSS font-face rules or font data URIs. [Vite build license option](https://vite.dev/config/build-options.html#build-license) · Browser delivery manifest (local evidence, not in the repo)

The two worker entry points were inspected separately. Their bundle graph had no installed package modules. The main bundle included Vite’s module-preload polyfill and preload helper, and Rolldown’s runtime. Review Vite’s `LICENSE.md`, Rolldown’s `LICENSE` and `THIRD-PARTY-LICENSE`, and Shallot’s separate `LICENSE-BOX3D` alongside the package root licenses. The Vite report did not enumerate any of these generated runtime modules or the embedded Rust components. [Box3D MIT notice](https://github.com/dylanebert/shallot/blob/d3db96c4a3eacb96ba9d80cc9d3d755b8a43bc9d/LICENSE-BOX3D) · Browser delivery manifest (local evidence, not in the repo)

The JavaScript served to browsers contained the exact base64 payloads for both generated Shallot physics kernels. The pinned build script compiles for `wasm32-unknown-unknown` and both source headers record Binaryen `wasm-opt` 132. [Pinned build script](https://github.com/larsboes/shallot/blob/d3db96c4a3eacb96ba9d80cc9d3d755b8a43bc9d/crates/physics/scripts/build-kernel.ts)

| Kernel | Decoded bytes | Rust build evidence |
| --- | ---: | --- |
| Single-threaded | 1,133,410 | Stable 1.99.1 and its prebuilt target standard library. [Stable Rust notices](https://github.com/rust-lang/rust/blob/58cf8f9c35b355199727627d07ae34a4e2846d67/COPYRIGHT) |
| Shared-memory | 1,223,302 | Nightly 2026-09-10 rebuilds `std` and `panic_abort` from source. The toolchain archive includes the root Rust licenses and separate notices for `compiler_builtins`. [Nightly Rust notices](https://github.com/rust-lang/rust/blob/a36d05efab632d1ddf902b6a5c33b6d5d3b64131/COPYRIGHT) · [Compiler builtins notice](https://github.com/rust-lang/rust/blob/a36d05efab632d1ddf902b6a5c33b6d5d3b64131/library/compiler-builtins/LICENSE.txt) |

### Browser dependency notice set · 2026-12-03

At `523cd8a`, the production server returned all 54 emitted artifacts with their exact unencoded build hashes. A Vite build with native licence reporting and module capture produced byte-identical game files. It confirmed the same six installed packages, Vite’s two generated preload modules and one Rolldown runtime module. Neither emitted worker contained installed package modules. The rendered module list contains no Shallot Bevy, AgX, Tony, glTF or font modules. The source and container inventories cover those package contents separately. [Vite licence reporting](https://vite.dev/config/build-options.html#build-license) · Current browser manifest (local evidence, not in the repo)

The browser notice evidence retains 10 files for the six packages and two generated-runtime providers. The seven registry archives matched their exact Bun lock integrities and their installed licence texts. Shallot’s two notices matched the pinned fork. This set links to the audited physics-kernel notices below. Contributor and art rights, title clearance, and the final public delivery review remain open.

At `3b69a60`, Vite 8.4.1 gave the same 54 production HTTP responses, dependency graph, generated runtime modules and two worker outputs as Vite 8.4.0 at `5ffce5f`. The updated Vite package bundles `wasm-feature-detect` 1.10.1 in its Node entry and includes its Apache-2.0 text and copyright in `LICENSE.md`. Keep this updated notice with Vite in the OCI distribution. The PostCSS 8.5.34 notice matches the previous text. Both registry archives match their Bun lock SHA-512 entries and installed notice files. Browser manifest and retained notices (local evidence, not in the repo) · [Vite patch](https://github.com/vitejs/vite/releases/tag/v8.4.1)

The exact Linux amd64 smoke image reached healthy with Vite 8.4.1 and PostCSS 8.5.34. The image’s Vite notice hash matches the verified registry copy. It was the only changed notice path or digest between the two tested images. Package metadata changed for Vite and PostCSS. Debian packages, runtime art, dependency media and the two standalone dependency Wasm files matched. [Compose smoke](https://github.com/larsboes/mythmeadow/actions/runs/47028046310/job/143985785697) · Assembled image inventory (local evidence, not in the repo)

### Physics kernel source and notices · 2026-12-03

Fablefurrow `523cd8a` served both installed Shallot kernels from the Vite output. The installed wrappers matched the fork pin, and each unencoded HTTP JavaScript response matched its emitted chunk. An isolated rebuild of the pinned Rust source with Binaryen 132 reproduced both decoded Wasm digests byte for byte. The stable build needed the declared `rust-src` component to reproduce the remapped panic-location paths. An extra `--Map` linker argument retained an input map for each build. [Pinned build recipe](https://github.com/larsboes/shallot/blob/d3db96c4a3eacb96ba9d80cc9d3d755b8a43bc9d/crates/physics/scripts/build-kernel.ts) · Verified manifest and link maps (local evidence, not in the repo)

Both link maps name `alloc`, `core`, `std`, `panic_abort`, `compiler_builtins`, `hashbrown` and `dlmalloc` as archive inputs. The final Wasm still carries panic-location paths for Rust plus `hashbrown` 0.17.1 and `dlmalloc` 0.2.14. Both Rust lockfiles agree on the versions and archive checksums for all 12 registry crates compiled by the shared-memory standard-library build. The evidence folder retains 38 checksum-verified notice files. It includes the Shallot and Box3D MIT texts, both Rust source releases’ copyright and licence texts, the separate `compiler_builtins` 0.1.160 notices including the LLVM exception, and the 12 registry packages’ notices. [Box3D notice](https://github.com/larsboes/shallot/blob/d3db96c4a3eacb96ba9d80cc9d3d755b8a43bc9d/LICENSE-BOX3D) · [Compiler builtins licence](https://github.com/rust-lang/rust/blob/a36d05efab632d1ddf902b6a5c33b6d5d3b64131/library/compiler-builtins/LICENSE.txt) · [Exact hashbrown package](https://crates.io/crates/hashbrown/0.17.1) · [Exact dlmalloc package](https://crates.io/crates/dlmalloc/0.2.14)

Use that conservative notice set for the physics-kernel release review. Link-time inlining and Binaryen optimization leave no complete accounting of which individual crate functions survive. Both shipped Wasm files lack custom sections. Review the browser package and generated loader notices above alongside the kernel set before public delivery.

## Linux amd64 production image inputs · 2026-12-02

Bun 1.4.5 reproduced the locked production package selection in a disposable install with `--os linux --cpu x64 --libc glibc`. It installed 55 packages, matching the Linux BuildKit log at `c1f6b65`. The manifest records 6,352 regular package files and the paths and hashes of the located notices, media, and native bindings. Shallot’s optional peer pulls in Playwright and Playwright Core, including its third-party notices and dashboard and trace-viewer assets. TypeGPU Kit includes the Inter font and its OFL. The Shallot Git package contains example fonts and music, glTF and texture fixtures, and separate notices. Production input manifest (local evidence, not in the repo) · [Linux Compose build](https://github.com/larsboes/mythmeadow/actions/runs/46985198384/job/143836893379)

The install includes the Linux x86-64 ELF bindings for Lightning CSS 1.33.0 and Rolldown 1.3.4. The Lightning CSS package carries MPL-2.0. Rolldown’s binding declares MIT, and its accompanying `rolldown` package carries the third-party license file. Preserve these files with the rest of the notices and confirm the applicable source provisions in any final distribution. The cross-platform install reconstructs build inputs on macOS. The CI job kept its built image local to the runner. Extracting a release image and checking its byte inventory and notice set remain release steps. [Lightning CSS package](https://registry.npmjs.org/lightningcss-linux-x64-gnu/1.33.0) · [Rolldown package](https://registry.npmjs.org/rolldown/1.3.4) · [Mozilla MPL 2.0](https://www.mozilla.org/en-US/MPL/2.0/)

## Assembled Linux amd64 image · 2026-12-03

The private Deployment smoke job on `383adc8` exported the merged filesystem of a disposable container from image config `sha256:2fe04808c1019297592a2fe9c10d4a87f218ea0e8963241a583c3a35e73d9a4e`. Its first seven layer diff IDs match the pinned public Bun base. The 55 installed application package declarations match the prior locked Linux reconstruction. All 226 application files and 39 art files match the Git tree by SHA-256. The image contains 80 Debian packages, 79 Debian notice paths, 102 application notice paths and 130 application dependency media paths. This confirms that Shallot examples and fixtures and TypeGPU Kit’s font travel with the assembled image. [Deployment smoke job](https://github.com/larsboes/mythmeadow/actions/runs/46998693798/job/143885041493) · Assembled image inventory (local evidence, not in the repo)

The inventory found 9,803 files under the Bun install cache with 299,187,778 logical bytes, counting each hardlink path. This measures file contents at those paths. Compressed image size is a separate measurement. The merged filesystem evidence covers this private CI build. A distribution audit still needs the actual release digest, hidden layer contents, and an approved notice and source set.

The rebuilt candidate `25f92ff` removes the Bun download cache inside the install step. The Deployment smoke test built and served config `sha256:61117df1dbffc28eb19dc2ad227e67f1bb8a72067ba2b0e26207de47448b34ab` with zero install-cache files. The 55 application declarations, 80 Debian packages, Bun binary, 226 application files, 39 art files, 181 notice paths and 130 dependency media paths matched the initial report. The initial and rebuilt candidates each retain the same seven pinned base layers. [Rebuilt image job](https://github.com/larsboes/mythmeadow/actions/runs/46999321858/job/143887480898) · Rebuilt image inventory (local evidence, not in the repo)

The assembled `/usr/local/bin/bun` has SHA-256 `f05d28a3862f4b84395c7fa32480b835dd47482e80b7e7a49a115227f0c06083`. This matches the executable in Bun's official v1.4.5 baseline Linux x64 archive, which has no separate notice or object-file payload. The base image attestation ties the Linux amd64 child to the v1.4.5 Debian build at `a7733435cf40429e3b35c36072769df2052b80f1`. Bun documents a local rebuild with modified JavaScriptCore, pins patched WebKit to `d6375c72affe0f70222cdcb45012b10f0bf3a9d5`, and uses a separate ThinLTO release profile. The reviewed assets and tagged licence page yielded no dedicated Bun relinking kit. Exact release object and PGO inputs, and a successful rebuild using the documented route, remain unverified. [Bun release archive](https://github.com/oven-sh/bun/releases/tag/bun-v1.4.5) · [Debian release job](https://github.com/oven-sh/bun/actions/runs/44490612123/job/135445582261) · [Bun licence and rebuild instructions](https://github.com/oven-sh/bun/blob/bun-v1.4.5/docs/project/license.mdx#L8-L20) · [WebKit pin](https://github.com/oven-sh/WebKit/releases/tag/autobuild-d6375c72affe0f70222cdcb45012b10f0bf3a9d5) · [Tagged release profile](https://github.com/oven-sh/bun/blob/bun-v1.4.5/scripts/build/profiles.ts#L129-L143)

### Verified Debian base layers and notices · 2026-12-03

The seven public Linux amd64 base layers match the image used by the private `14bffe2` Deployment smoke job. The audit verified both manifest digests, the config digest, all seven compressed blob SHA-256 digests and their decompressed diff IDs against the built image. Reading the tar changesets found no whiteouts. Nineteen prior regular entries remain in earlier layers beneath replacements by Debian package administration or account setup. None is a notice path. Base-layer audit (local evidence, not in the repo) · [Deployment inventory](https://github.com/larsboes/mythmeadow/actions/runs/47012544343/job/143933798827) · [OCI layer format](https://github.com/opencontainers/image-spec/blob/main/layer.md)

The rebuilt root filesystem matches all 80 Debian package records, 79 Debian notice paths and the Bun executable hash. The private notice packet includes those notices, Debian’s shared licenses and two package documentation aliases. It maps all 80 binary packages to 56 source package versions from dpkg and verifies the copyright file reached by each binary package. The current CI image also matches `25f92ff` on all 55 npm declarations, 39 art paths, 181 notice paths, 130 dependency media paths and the empty install cache. The packet inventories the pinned public base and the private merged filesystem. Review of the application layers follows below. Corresponding source or relinking materials still need review for release. Debian notice packet (local evidence, not in the repo)

### Verified retained application layers · 2026-12-03

The private `4e00097` Deployment smoke job verified the saved config against its archive digest, then checked all 14 uncompressed layer digests against Docker’s inspected image. The first seven match the audited public base. The other seven contain 6,626 application entries, including the 39 runtime art files. The raw layer audit found no whiteouts, no Bun install-cache payloads, and no application paths overwritten or absent from the merged filesystem. The 19 hidden entries match the base-layer replacement count. The merged image has the same 55 application declarations, 80 Debian versions, 39 art paths, 181 notice paths and 130 dependency media paths as `25f92ff`. Full layered and merged inventory (local evidence, not in the repo) · [Deployment smoke job](https://github.com/larsboes/mythmeadow/actions/runs/47015209584/job/143942859347)

### Debian source archives for installed versions · 2026-12-03

Signed Debian source indexes identify file URLs and SHA-256 digests for all 56 exact source versions in the private image. The current trixie, trixie-security, and trixie-updates indexes supply 55 of them. A signed trixie snapshot supplies the superseded `base-files=13.8+deb13u7` record. Its two source files were downloaded and matched the signed SHA-256 values. The remaining 55 file sets were inventoried from their indexes. Assembling the source package for a distribution remains a release step. Exact Debian source archive records (local evidence, not in the repo) · [Debian Snapshot](https://snapshot.debian.org/)

### Dependency files in the assembled image · 2026-12-03

The private Linux job for `6d0c53f` checked all 14 layers and the merged filesystem. The updated inventory contains 161 application dependency notice paths, 177 dependency media paths, and two standalone WebAssembly files. Every prior notice and media entry matched by hash. All 161 application notice paths matched the frozen Linux install and were retained as 96 distinct notice contents. The merged filesystem fingerprint matched the previous candidate. [Linux image job](https://github.com/larsboes/mythmeadow/actions/runs/47017493810/job/143950554449) · Assembled image inventory (local evidence, not in the repo) · Verified notice packet (local evidence, not in the repo)

The follow-up image at `9192924` verified all 14 layers and matched the previous inventory for packages, notices, third-party media, WebAssembly, and the 39 runtime art files. Its changed application payloads were the map and intro HTML and styles. All three hashes matched the repository files. [Current Linux image job](https://github.com/larsboes/mythmeadow/actions/runs/47022472692/job/143967341709) · Current assembled image inventory (local evidence, not in the repo)

| Files | Evidence and remaining work |
| --- | --- |
| TypeGPU Kit and Shallot fonts | TypeGPU Kit documents its Inter 4.1 subset and the derived font atlas. Its packaged OFL matches the official release. Shallot carries OFL files beside the IBM Plex and JetBrains Mono example fonts and both copies of Inter. [Inter 4.1](https://github.com/rsms/inter/releases/tag/v4.1) |
| Playwright dashboard and viewer | Five first-party logo files match the pinned Playwright source. Three copies of the Codicons TTF match the exact VS Code font. The package lacks the Codicons-specific attribution. Four standalone browser SVGs and six inline dashboard SVGs match Playwright’s locked Browser Logos inputs. The collection reserves logos and trademarks to their owners. Separate grants for those files remain unverified. [Playwright dashboard imports](https://github.com/microsoft/playwright/blob/be480cb5adbb37990e8c7042025ae2dedfdc330a/packages/dashboard/src/icons.tsx) · [VS Code notices](https://github.com/microsoft/vscode/blob/7c310e7b31e011bda853bc0808905d0320b344f8/ThirdPartyNotices.txt#L1788) · [Codicons terms](https://github.com/microsoft/vscode-codicons#legal-notices) · [Browser Logos terms](https://github.com/alrra/browser-logos#legal) |
| Shallot examples and fixtures | The packaged wood notice identifies the resized ambientCG CC0 texture. The Basis fixtures document generated inputs. Shallot’s pinned brand data reproduced all 30 example SVGs and the native PNG and ICO. The Tony McMapface MIT notice matches the pinned origin byte for byte. The AgX conversion recipe points to an AgXc PNG. The cited revision contains no licence file, and the grant for that exact input remains unverified. A few sample images still need individual source confirmation. [Wood Floor 051](https://ambientcg.com/a/WoodFloor051) · [Tony McMapface MIT](https://github.com/h3r2tic/tony-mc-mapface/blob/909e51c8a74251fd828770248476cb084081e08c/LICENSE-MIT) · [Pinned AgXc tree](https://api.github.com/repos/MrLixm/AgXc/git/trees/898198e0490b0551ed81412a0c22e0b72fffb7cd?recursive=1) |
| Shallot glTF models | All 26 files across six third-party fixture folders match their pinned Khronos sources byte for byte. Box Textured and Cesium Milk Truck reference separate Cesium trademark terms absent from the image. The original terms are staged for review. Six other glTF files declare CC0 in their model metadata. The package README identifies the synthetic MIT fixtures and the MIT Sparse Accessor derivative. [Khronos fixture sources](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/2bac6f8c57bf471df0d2a1e8a8ec023c7801dddf/Models) · Model hashes, asset metadata, and trademark terms (local evidence, not in the repo) |
| Standalone WebAssembly | Playwright’s WebP codec has a separate libwebp and Emscripten notice. Shallot’s MIT audio module rebuilt byte for byte with pinned Rust 1.99.1 and Binaryen 132. A second build produced the same bytes and a link map identifying the Rust standard libraries, compiler builtins and dlmalloc 0.2.14. Seven verified text files document the Shallot and Rust runtime notices. Audio rebuild and notices (local evidence, not in the repo) |

The frozen Linux install with `--production --omit peer` removed Playwright, Playwright Core, `@typegpu/color` and `@typegpu/noise`. It retained the version of every remaining package and both Linux native bindings. Two disposable Mac servers delivered byte-identical copies of all 54 HTTP artifacts and `/healthz` and admitted the room creator and an invited guest over WebSocket. The deployment-image variant remains a proposal. Package delta and local parity evidence (local evidence, not in the repo) · [Production image peer dependencies · 2026-12-03](../owner-decisions.md)

### Compression libraries bundled into Bun · 2026-12-03

The official Bun 1.4.5 Linux amd64 executable matches the assembled image’s Bun hash and contains the exact source pins for zstd 1.5.7 and zlib-ng 2.3.3. The ELF dynamic dependency list contains neither library. The evidence includes both upstream notices and the pinned zstd source files carrying the xxHash and divsufsort notices. Executable verification and notice sources (local evidence, not in the repo) · [zstd source licence](https://github.com/meta/zstd/blob/f8745da6ff1ad1e7bab384bd1f9d742439278e99/LICENSE) · [zlib-ng source licence](https://github.com/zlib-ng/zlib-ng/blob/12731092979c6d07f42da27da673a9f6c7b13586/LICENSE.md)

## Locked packages

| Package | Version or commit | Declared SPDX | Source |
| --- | --- | --- | --- |
| `@babel/code-frame` | `7.29.7` | MIT | [Exact release](https://registry.npmjs.org/@babel%2Fcode-frame/7.29.7) |
| `@babel/generator` | `7.29.15` | MIT | [Exact release](https://registry.npmjs.org/@babel%2Fgenerator/7.29.15) |
| `@babel/helper-globals` | `7.29.7` | MIT | [Exact release](https://registry.npmjs.org/@babel%2Fhelper-globals/7.29.7) |
| `@babel/helper-string-parser` | `7.29.15` | MIT | [Exact release](https://registry.npmjs.org/@babel%2Fhelper-string-parser/7.29.15) |
| `@babel/helper-validator-identifier` | `7.29.7` | MIT | [Exact release](https://registry.npmjs.org/@babel%2Fhelper-validator-identifier/7.29.7) |
| `@babel/parser` | `7.29.15` | MIT | [Exact release](https://registry.npmjs.org/@babel%2Fparser/7.29.15) |
| `@babel/template` | `7.29.7` | MIT | [Exact release](https://registry.npmjs.org/@babel%2Ftemplate/7.29.7) |
| `@babel/traverse` | `7.29.15` | MIT | [Exact release](https://registry.npmjs.org/@babel%2Ftraverse/7.29.15) |
| `@babel/types` | `7.29.15` | MIT | [Exact release](https://registry.npmjs.org/@babel%2Ftypes/7.29.15) |
| `@dylanebert/shallot` | `d3db96c4a3eacb96ba9d80cc9d3d755b8a43bc9d` | MIT | [Exact release](https://github.com/larsboes/shallot/blob/d3db96c4a3eacb96ba9d80cc9d3d755b8a43bc9d/LICENSE) |
| `@jridgewell/gen-mapping` | `0.3.13` | MIT | [Exact release](https://registry.npmjs.org/@jridgewell%2Fgen-mapping/0.3.13) |
| `@jridgewell/remapping` | `2.3.5` | MIT | [Exact release](https://registry.npmjs.org/@jridgewell%2Fremapping/2.3.5) |
| `@jridgewell/resolve-uri` | `3.1.3` | MIT | [Exact release](https://registry.npmjs.org/@jridgewell%2Fresolve-uri/3.1.3) |
| `@jridgewell/sourcemap-codec` | `1.6.0` | MIT | [Exact release](https://registry.npmjs.org/@jridgewell%2Fsourcemap-codec/1.6.0) |
| `@jridgewell/trace-mapping` | `0.3.31` | MIT | [Exact release](https://registry.npmjs.org/@jridgewell%2Ftrace-mapping/0.3.31) |
| `@oxc-project/types` | `0.160.0` | MIT | [Exact release](https://registry.npmjs.org/@oxc-project%2Ftypes/0.160.0) |
| `@playwright/test` | `1.65.2` | Apache-2.0 | [Exact release](https://registry.npmjs.org/@playwright%2Ftest/1.65.2) |
| `@rolldown/binding-android-arm-eabi` | `1.3.4` | MIT | [Exact release](https://registry.npmjs.org/@rolldown%2Fbinding-android-arm-eabi/1.3.4) |
| `@rolldown/binding-android-arm64` | `1.3.4` | MIT | [Exact release](https://registry.npmjs.org/@rolldown%2Fbinding-android-arm64/1.3.4) |
| `@rolldown/binding-darwin-arm64` | `1.3.4` | MIT | [Exact release](https://registry.npmjs.org/@rolldown%2Fbinding-darwin-arm64/1.3.4) |
| `@rolldown/binding-darwin-x64` | `1.3.4` | MIT | [Exact release](https://registry.npmjs.org/@rolldown%2Fbinding-darwin-x64/1.3.4) |
| `@rolldown/binding-freebsd-x64` | `1.3.4` | MIT | [Exact release](https://registry.npmjs.org/@rolldown%2Fbinding-freebsd-x64/1.3.4) |
| `@rolldown/binding-linux-arm-gnueabihf` | `1.3.4` | MIT | [Exact release](https://registry.npmjs.org/@rolldown%2Fbinding-linux-arm-gnueabihf/1.3.4) |
| `@rolldown/binding-linux-arm64-gnu` | `1.3.4` | MIT | [Exact release](https://registry.npmjs.org/@rolldown%2Fbinding-linux-arm64-gnu/1.3.4) |
| `@rolldown/binding-linux-arm64-musl` | `1.3.4` | MIT | [Exact release](https://registry.npmjs.org/@rolldown%2Fbinding-linux-arm64-musl/1.3.4) |
| `@rolldown/binding-linux-ppc64-gnu` | `1.3.4` | MIT | [Exact release](https://registry.npmjs.org/@rolldown%2Fbinding-linux-ppc64-gnu/1.3.4) |
| `@rolldown/binding-linux-s390x-gnu` | `1.3.4` | MIT | [Exact release](https://registry.npmjs.org/@rolldown%2Fbinding-linux-s390x-gnu/1.3.4) |
| `@rolldown/binding-linux-x64-gnu` | `1.3.4` | MIT | [Exact release](https://registry.npmjs.org/@rolldown%2Fbinding-linux-x64-gnu/1.3.4) |
| `@rolldown/binding-linux-x64-musl` | `1.3.4` | MIT | [Exact release](https://registry.npmjs.org/@rolldown%2Fbinding-linux-x64-musl/1.3.4) |
| `@rolldown/binding-openharmony-arm64` | `1.3.4` | MIT | [Exact release](https://registry.npmjs.org/@rolldown%2Fbinding-openharmony-arm64/1.3.4) |
| `@rolldown/binding-wasm32-wasi` | `1.3.4` | MIT | [Exact release](https://registry.npmjs.org/@rolldown%2Fbinding-wasm32-wasi/1.3.4) |
| `@rolldown/binding-win32-arm64-msvc` | `1.3.4` | MIT | [Exact release](https://registry.npmjs.org/@rolldown%2Fbinding-win32-arm64-msvc/1.3.4) |
| `@rolldown/binding-win32-x64-msvc` | `1.3.4` | MIT | [Exact release](https://registry.npmjs.org/@rolldown%2Fbinding-win32-x64-msvc/1.3.4) |
| `@rolldown/pluginutils` | `1.1.1` | MIT | [Exact release](https://registry.npmjs.org/@rolldown%2Fpluginutils/1.1.1) |
| `@typegpu/color` | `0.12.2` | MIT | [Exact release](https://registry.npmjs.org/@typegpu%2Fcolor/0.12.2) |
| `@typegpu/kit` | `0.1.1` | MIT | [Exact release](https://registry.npmjs.org/@typegpu%2Fkit/0.1.1) |
| `@typegpu/noise` | `0.12.1` | MIT | [Exact release](https://registry.npmjs.org/@typegpu%2Fnoise/0.12.1) |
| `@types/bun` | `1.4.5` | MIT | [Exact release](https://registry.npmjs.org/@types%2Fbun/1.4.5) |
| `@types/node` | `26.6.6` | MIT | [Exact release](https://registry.npmjs.org/@types%2Fnode/26.6.6) |
| `@typescript/typescript-aix-ppc64` | `7.0.2` | Apache-2.0 | [Exact release](https://registry.npmjs.org/@typescript%2Ftypescript-aix-ppc64/7.0.2) |
| `@typescript/typescript-darwin-arm64` | `7.0.2` | Apache-2.0 | [Exact release](https://registry.npmjs.org/@typescript%2Ftypescript-darwin-arm64/7.0.2) |
| `@typescript/typescript-darwin-x64` | `7.0.2` | Apache-2.0 | [Exact release](https://registry.npmjs.org/@typescript%2Ftypescript-darwin-x64/7.0.2) |
| `@typescript/typescript-freebsd-arm64` | `7.0.2` | Apache-2.0 | [Exact release](https://registry.npmjs.org/@typescript%2Ftypescript-freebsd-arm64/7.0.2) |
| `@typescript/typescript-freebsd-x64` | `7.0.2` | Apache-2.0 | [Exact release](https://registry.npmjs.org/@typescript%2Ftypescript-freebsd-x64/7.0.2) |
| `@typescript/typescript-linux-arm` | `7.0.2` | Apache-2.0 | [Exact release](https://registry.npmjs.org/@typescript%2Ftypescript-linux-arm/7.0.2) |
| `@typescript/typescript-linux-arm64` | `7.0.2` | Apache-2.0 | [Exact release](https://registry.npmjs.org/@typescript%2Ftypescript-linux-arm64/7.0.2) |
| `@typescript/typescript-linux-loong64` | `7.0.2` | Apache-2.0 | [Exact release](https://registry.npmjs.org/@typescript%2Ftypescript-linux-loong64/7.0.2) |
| `@typescript/typescript-linux-mips64el` | `7.0.2` | Apache-2.0 | [Exact release](https://registry.npmjs.org/@typescript%2Ftypescript-linux-mips64el/7.0.2) |
| `@typescript/typescript-linux-ppc64` | `7.0.2` | Apache-2.0 | [Exact release](https://registry.npmjs.org/@typescript%2Ftypescript-linux-ppc64/7.0.2) |
| `@typescript/typescript-linux-riscv64` | `7.0.2` | Apache-2.0 | [Exact release](https://registry.npmjs.org/@typescript%2Ftypescript-linux-riscv64/7.0.2) |
| `@typescript/typescript-linux-s390x` | `7.0.2` | Apache-2.0 | [Exact release](https://registry.npmjs.org/@typescript%2Ftypescript-linux-s390x/7.0.2) |
| `@typescript/typescript-linux-x64` | `7.0.2` | Apache-2.0 | [Exact release](https://registry.npmjs.org/@typescript%2Ftypescript-linux-x64/7.0.2) |
| `@typescript/typescript-netbsd-arm64` | `7.0.2` | Apache-2.0 | [Exact release](https://registry.npmjs.org/@typescript%2Ftypescript-netbsd-arm64/7.0.2) |
| `@typescript/typescript-netbsd-x64` | `7.0.2` | Apache-2.0 | [Exact release](https://registry.npmjs.org/@typescript%2Ftypescript-netbsd-x64/7.0.2) |
| `@typescript/typescript-openbsd-arm64` | `7.0.2` | Apache-2.0 | [Exact release](https://registry.npmjs.org/@typescript%2Ftypescript-openbsd-arm64/7.0.2) |
| `@typescript/typescript-openbsd-x64` | `7.0.2` | Apache-2.0 | [Exact release](https://registry.npmjs.org/@typescript%2Ftypescript-openbsd-x64/7.0.2) |
| `@typescript/typescript-sunos-x64` | `7.0.2` | Apache-2.0 | [Exact release](https://registry.npmjs.org/@typescript%2Ftypescript-sunos-x64/7.0.2) |
| `@typescript/typescript-win32-arm64` | `7.0.2` | Apache-2.0 | [Exact release](https://registry.npmjs.org/@typescript%2Ftypescript-win32-arm64/7.0.2) |
| `@typescript/typescript-win32-x64` | `7.0.2` | Apache-2.0 | [Exact release](https://registry.npmjs.org/@typescript%2Ftypescript-win32-x64/7.0.2) |
| `@webgpu/types` | `0.1.74` | BSD-3-Clause | [Exact release](https://registry.npmjs.org/@webgpu%2Ftypes/0.1.74) |
| `ast-kit` | `2.2.0` | MIT | [Exact release](https://registry.npmjs.org/ast-kit/2.2.0) |
| `bun-types` | `1.4.5` | MIT | [Exact release](https://registry.npmjs.org/bun-types/1.4.5) |
| `debug` | `4.4.3` | MIT | [Exact release](https://registry.npmjs.org/debug/4.4.3) |
| `defu` | `6.1.7` | MIT | [Exact release](https://registry.npmjs.org/defu/6.1.7) |
| `detect-libc` | `2.1.2` | Apache-2.0 | [Exact release](https://registry.npmjs.org/detect-libc/2.1.2) |
| `fdir` | `6.5.0` | MIT | [Exact release](https://registry.npmjs.org/fdir/6.5.0) |
| `fsevents` | `2.3.3` | MIT | [Exact release](https://registry.npmjs.org/fsevents/2.3.3) |
| `js-tokens` | `4.0.0` | MIT | [Exact release](https://registry.npmjs.org/js-tokens/4.0.0) |
| `jsesc` | `3.1.0` | MIT | [Exact release](https://registry.npmjs.org/jsesc/3.1.0) |
| `lightningcss` | `1.33.0` | MPL-2.0 | [Exact release](https://registry.npmjs.org/lightningcss/1.33.0) |
| `lightningcss-android-arm64` | `1.33.0` | MPL-2.0 | [Exact release](https://registry.npmjs.org/lightningcss-android-arm64/1.33.0) |
| `lightningcss-darwin-arm64` | `1.33.0` | MPL-2.0 | [Exact release](https://registry.npmjs.org/lightningcss-darwin-arm64/1.33.0) |
| `lightningcss-darwin-x64` | `1.33.0` | MPL-2.0 | [Exact release](https://registry.npmjs.org/lightningcss-darwin-x64/1.33.0) |
| `lightningcss-freebsd-x64` | `1.33.0` | MPL-2.0 | [Exact release](https://registry.npmjs.org/lightningcss-freebsd-x64/1.33.0) |
| `lightningcss-linux-arm-gnueabihf` | `1.33.0` | MPL-2.0 | [Exact release](https://registry.npmjs.org/lightningcss-linux-arm-gnueabihf/1.33.0) |
| `lightningcss-linux-arm64-gnu` | `1.33.0` | MPL-2.0 | [Exact release](https://registry.npmjs.org/lightningcss-linux-arm64-gnu/1.33.0) |
| `lightningcss-linux-arm64-musl` | `1.33.0` | MPL-2.0 | [Exact release](https://registry.npmjs.org/lightningcss-linux-arm64-musl/1.33.0) |
| `lightningcss-linux-x64-gnu` | `1.33.0` | MPL-2.0 | [Exact release](https://registry.npmjs.org/lightningcss-linux-x64-gnu/1.33.0) |
| `lightningcss-linux-x64-musl` | `1.33.0` | MPL-2.0 | [Exact release](https://registry.npmjs.org/lightningcss-linux-x64-musl/1.33.0) |
| `lightningcss-win32-arm64-msvc` | `1.33.0` | MPL-2.0 | [Exact release](https://registry.npmjs.org/lightningcss-win32-arm64-msvc/1.33.0) |
| `lightningcss-win32-x64-msvc` | `1.33.0` | MPL-2.0 | [Exact release](https://registry.npmjs.org/lightningcss-win32-x64-msvc/1.33.0) |
| `magic-string` | `0.30.21` | MIT | [Exact release](https://registry.npmjs.org/magic-string/0.30.21) |
| `ms` | `2.1.3` | MIT | [Exact release](https://registry.npmjs.org/ms/2.1.3) |
| `nanoid` | `3.3.20` | MIT | [Exact release](https://registry.npmjs.org/nanoid/3.3.20) |
| `napi-windows-process-start-time` | `0.1.0` | MIT | [Exact release](https://registry.npmjs.org/napi-windows-process-start-time/0.1.0) |
| `pathe` | `2.0.3` | MIT | [Exact release](https://registry.npmjs.org/pathe/2.0.3) |
| `picocolors` | `1.1.1` | ISC | [Exact release](https://registry.npmjs.org/picocolors/1.1.1) |
| `picomatch` | `4.0.7` | MIT | [Exact release](https://registry.npmjs.org/picomatch/4.0.7) |
| `playwright` | `1.65.2` | Apache-2.0 | [Exact release](https://registry.npmjs.org/playwright/1.65.2) |
| `playwright-core` | `1.65.2` | Apache-2.0 | [Exact release](https://registry.npmjs.org/playwright-core/1.65.2) |
| `postcss` | `8.5.33` | MIT | [Exact release](https://registry.npmjs.org/postcss/8.5.33) |
| `rolldown` | `1.3.4` | MIT | [Exact release](https://registry.npmjs.org/rolldown/1.3.4) |
| `source-map-js` | `1.2.4` | BSD-3-Clause | [Exact release](https://registry.npmjs.org/source-map-js/1.2.4) |
| `tinyest` | `0.3.4` | MIT | [Exact release](https://registry.npmjs.org/tinyest/0.3.4) |
| `tinyest-for-wgsl` | `0.4.4` | MIT | [Exact release](https://registry.npmjs.org/tinyest-for-wgsl/0.4.4) |
| `tinyglobby` | `0.2.17` | MIT | [Exact release](https://registry.npmjs.org/tinyglobby/0.2.17) |
| `tsover-runtime` | `0.0.7` | Apache-2.0 | [Exact release](https://registry.npmjs.org/tsover-runtime/0.0.7) |
| `typed-binary` | `4.3.5` | MIT | [Exact release](https://registry.npmjs.org/typed-binary/4.3.5) |
| `typegpu` | `0.12.12` | MIT | [Exact release](https://registry.npmjs.org/typegpu/0.12.12) |
| `typescript` | `7.0.2` | Apache-2.0 | [Exact release](https://registry.npmjs.org/typescript/7.0.2) |
| `undici-types` | `8.9.0` | MIT | [Exact release](https://registry.npmjs.org/undici-types/8.9.0) |
| `unplugin` | `3.7.0` | MIT | [Exact release](https://registry.npmjs.org/unplugin/3.7.0) |
| `unplugin-typegpu` | `0.12.9` | MIT | [Exact release](https://registry.npmjs.org/unplugin-typegpu/0.12.9) |
| `vite` | `8.4.0` | MIT | [Exact release](https://registry.npmjs.org/vite/8.4.0) |
| `webpack-virtual-modules` | `0.6.2` | MIT | [Exact release](https://registry.npmjs.org/webpack-virtual-modules/0.6.2) |
| `wgpu-matrix` | `3.4.2` | MIT | [Exact release](https://registry.npmjs.org/wgpu-matrix/3.4.2) |

## Local arm64 image and public export dry run · 2026-12-15

At `1ba2d85`, `FABLEFURROW_IMAGE_INVENTORY=1 sh deploy/smoke-compose.sh` passed on OrbStack (Linux arm64). Compose verified 79 runtime art files. No layer had whiteouts or Bun cache entries, and no app or cache path existed only in the export. Of the 55 installed packages, 54 have their own notice file. `@rolldown/binding-linux-arm64-gnu` has none; as for the amd64 binding above, the `rolldown` package carries the licence. Inventory output (local evidence, not in the repo).

The documented public export of the same HEAD first contained `Mythmeadow-Vault/`, and every name-check match came from it. `.gitattributes` now marks the vault `export-ignore`. After that change, the export had 607 files, the name check and data-file check printed nothing, and `gitleaks git` found no leaks. Still open: the name check (owner), the amd64 image inventory for the target host, and the final notice bundle.
