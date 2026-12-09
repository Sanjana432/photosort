# Engineering walkthrough

## Reproduce the comparison

Use the [README setup](README.md) to start the bundled demo and run the checks.

Run the sample library, inspect the exact duplicate pair, then change the near-duplicate threshold and compare a similar image.

## Verify the result

Hashes agree for exact byte copies. A perceptual match needs visual review and must remain distinguishable from exact equality.

## Explain the tradeoff

Processing images in a worker keeps the main thread responsive. Perceptual similarity can confuse repeated patterns and requires a human decision before any deletion.
