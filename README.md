# PhotoSort

PhotoSort helps you review copies in a camera roll before cleaning it up. It compares exact file contents separately from visual resemblance. The photo data stays in the browser and the original files stay untouched.

## Run locally

Requires Python 3.11 or newer and a current browser with Web Workers, Web Crypto, and OffscreenCanvas. From the repository, run:

```console
python -m photosort serve
```

Open [the scanner](http://127.0.0.1:8153/).

1. Select **Scan sample photos**. Seven local images include two pairs of identical files, two distinct warm re-encodes, and an unrelated street scene. The browser creates all of them from synthetic drawings.
2. Open **Exact copies** to see the copies that add no unique bytes. The space estimate keeps one copy from every exact group.
3. Open **Looks alike** and adjust **Visual match tolerance**. Inspect the previews side by side. A match suggests a review, and you decide what belongs in your library.
4. Select JPEG, PNG, or WebP photos of your own. The file picker and drop area start a new scan. **Clear scan** or closing the page releases the current review.

## How it works

- A module worker handles file reads, hashing, and image decoding, allowing the page to stay responsive. Canceling terminates the worker. The local server serves only the application assets and applies a Content Security Policy that disallows outbound script requests through fetch.
- Web Crypto computes a SHA-256 digest from the original bytes. Exact groups use a hash map. Additional copies share the decoded signature and preview. The exact-space estimate sums the bytes in each group beyond the first member.
- For visual review, an offscreen canvas renders a luminance sample at 9 × 8 pixels. Comparing each pixel with its neighbor creates a 64-bit difference hash. A Hamming distance measures how many bits differ. Each exact group contributes a single representative to visual comparisons.
- Visual groups use a deterministic greedy complete-link pass in filename order. Every pair in a group must meet the selected cutoff. Similarity is not transitive. If A resembles B and B resembles C, A and C still need to pass their own comparison. There can be alternative valid groupings depending on which item goes first.
- dHash is a compact screening heuristic. Major crops or rotations can hide copies, and unrelated images with similar luminance structure can match. The dashboard reports estimated reclaimable bytes only for exact copies. HEIC and video are outside the scanner. Animated files are judged by the frame the browser decodes.

A scan is limited to 120 input files, 18 MiB per file, 180 MiB total, and 24 megapixels per decoded photo. The visual grouping pass is quadratic in the number of distinct images. For a much larger library, an index such as a BK-tree could narrow Hamming-neighborhood comparisons before grouping.

See the [Web Crypto specification](https://www.w3.org/TR/webcrypto-2/#SubtleCrypto-method-digest) and [HTML Canvas standard](https://html.spec.whatwg.org/multipage/canvas.html#the-offscreencanvas-interface) for the browser primitives.

## Verify

```console
node --test tests/engine.test.mjs
python -m unittest discover -s tests -v
```

Tests cover byte-level hashing, exact-space accounting, directional dHash, threshold behavior, a non-transitive bridge, and the local server's asset routes and request rules. A useful follow-on experiment is to label photo pairs and compare precision and recall by threshold across resize, JPEG re-encode, crop, and rotation.

[Engineering walkthrough](ENGINEERING.md) covers a reproducible comparison, the expected evidence, and the model boundary.
