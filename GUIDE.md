# ARJO Resize — Guide

Batch-resize, compress and watermark images on Linux — fully offline.
Originals are never modified.

## Add images

- Drag and drop, use **Choose images…**, or paste from the clipboard.
- Up to 200 files per batch, 60 MB each. Files that are not images, are
  empty, or cannot be decoded are listed with the reason and skipped; the
  rest of the batch still processes.

## Resize modes

- **Longest side at most** — fit the longest side to a pixel limit.
- **Percent** — scale by a percentage.
- **Exact width / height** — the other side follows the aspect ratio.
- **Fit in box** — fit inside width × height; turn off *Keep aspect* to
  stretch to the exact size.
- **Never upscale** (on by default) prevents enlarging small images.

## Compress

- JPEG for photos, WebP for a smaller modern format, PNG for lossless.
- Quality applies to JPEG/WebP. Transparent images saved as JPEG are
  flattened onto the chosen background color.
- The preview shows the first image with current settings and its exact
  output size before you save anything.

## Watermark

- Optional text watermark: corner, center, or tiled diagonally, with
  opacity and size relative to the image. It is drawn into the pixels.

## Save

- **Process & save to folder…** asks for one output folder. Existing files
  are never overwritten — a ` (2)`, ` (3)` suffix is added instead.
- Names are `original + suffix + -WIDTHxHEIGHT + extension`.
- Output is capped at 100 megapixels for encoder safety; animated images
  use their first frame. Photo orientation (EXIF) is honoured.
- The result reports how many files were saved and the total size change.
