# Virtual fitting demo assets

Source: the user-selected [MotionSites Virtual Fitting prompt](https://motionsites.ai/?prompt=virtual-fitting), copied using its public Copy full prompt control on 2026-12-04. The three image URLs were supplied in that prompt. The images.higgs.ai transformation service returned 403; the original CloudFront asset URLs explicitly present in those URLs were accessible. Files are converted to WebP with transparency retained, keeping the original sprite dimensions and crop positions.

- `room.webp`: living room backdrop.
- `model.webp`: five pre-rendered model outfits; not live AI generation.
- `garments.webp`: the corresponding garment sprite sheet.

`model-extra.webp` and `garments-extra.webp` extend the demo with an indigo denim jacket, a forest-green sweater and a khaki field jacket. They were generated as one transparent sprite sheet with the existing model as a visual reference, then repacked as WebP for the same carousel.

`model-wardrobe.webp` and `garments-wardrobe.webp` reuse that format for cargo pants, a crossbody bag with loose jeans, and a baseball cap with pleated trousers.

`model-lookbook.webp` and `garments-lookbook.webp` use generated artwork based on these styling references:

- Olive overshirt, white tee and light chinos ([Modesona](https://www.modesona.com/en/outfit-ideas/men/overshirt-and-chinos)).
- Burgundy and navy rugby shirt with cream trousers ([LookSprout](https://looksprout.com/collections/rugby-shirt-outfits/)).
- Black blazer with grey trousers ([Ape to Gentleman](https://www.apetogentleman.com/mens-separates-blazer-trouser-combinations/)).

WEAR images are separate: `lab/wear-catalogue.json` stores source URLs only. No WEAR image bytes are bundled here. Original asset and WEAR image rights remain with their respective owners; this implementation does not establish a license to redistribute or process third-party content.
