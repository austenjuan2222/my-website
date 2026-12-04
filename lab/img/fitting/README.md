# Virtual fitting demo assets

Source: the user-selected [MotionSites Virtual Fitting prompt](https://motionsites.ai/?prompt=virtual-fitting), copied using its public Copy full prompt control on 2026-12-04. The three image URLs were supplied in that prompt. The images.higgs.ai transformation service returned 403; the original CloudFront asset URLs explicitly present in those URLs were accessible. Files are converted to WebP with transparency retained, keeping the original sprite dimensions and crop positions.

- `room.webp`: living room backdrop.
- `model.webp`: five pre-rendered model outfits; not live AI generation.
- `garments.webp`: the corresponding garment sprite sheet.

WEAR images are separate: `lab/wear-catalogue.json` stores source URLs only. No WEAR image bytes are bundled here. Original asset and WEAR image rights remain with their respective owners; this implementation does not establish a license to redistribute or process third-party content.
