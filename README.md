# Hadejia Flood Mapping 2024

**Muhammad Alamin Usman | Applied geospatial research portfolio**

Satellite-based assessment of potential flood inundation in Hadejia, Jigawa State, Nigeria, during August 2024. This project uses Sentinel-1 SAR and Google Earth Engine to investigate flood expansion and recession, with relevance to future flood early-warning research and agricultural resilience.

![Three-date flood agreement maps](Hadejia_Flood_Maps.png)

## Results

| Observation | Refined potential inundation (km²) | Share of analysis area |
|---|---:|---:|
| 5 August 2024 | 5.202 | 1.68% |
| 17 August 2024 | 28.076 | 9.08% |
| 29 August 2024 | 25.059 | 8.10% |

The maximum observed extent occurred on 17 August. Approximately 68.2% of that extent satisfied all three nested thresholds. All three dates passed internal area conservation checks.

## Methodology

- Sentinel-1 IW VV/VH, ascending relative orbit 59; July 2024 median baseline.
- 30 m radius focal median filtering and dual-polarization backscatter change detection.
- Three nested threshold scenarios; JRC historical water occurrence threshold of 90%.
- SRTM slope threshold of 5 degrees; minimum eight connected pixels (eight-neighbour connectivity).
- 10 m analysis grid, EPSG:32632; unweighted pixel-centre area summation.

## Repository contents and execution

- `01_prepare_agreement.js`: Version 3 Earth Engine processing. Set ASSET to an asset path in your own Earth Engine project, run Phase A and complete its asset export; Phase B is optional sensitivity analysis.
- `02_refine_agreement.js`: corrected Stage 5E.1. Set ASSET to the same path; run the statistics and raster export tasks.
- `03_optical_comparison.js`: attempted Sentinel-2 comparison. Replace the placeholder asset path with the same asset ID.
- `Hadejia_5E1_Verified_Statistics.csv`: final area statistics and internal checks.
- `Hadejia_V3_Results.csv`: earlier sensitivity results.
- `Hadejia_Spatial_Transitions.csv`: spatial transitions using nominal projected pixel area.
- `Hadejia_5E1_Refined_Agreement.tif`: three-date raster (August 5, 17, 29); values 1–3 indicate threshold agreement.
- `Hadejia_Flood_Maps.png`: comparative maps.
- `Hadejia_Stage6_Optical_Comparison.csv`: optical comparison results.

## Scientific limitations

The maps represent potential inundation, not independently validated flood boundaries or a predictive early-warning system. Sentinel-2 comparison yielded no valid comparison pixels; accuracy metrics are not reported. Missing JRC occurrence values were not treated as persistent water. The geometry-to-raster area difference remains approximately 1.19 km². The exported raster does not reliably distinguish outside-domain zeros from non-detection; use an explicit domain mask for future validation. The 10 m grid does not increase native SRTM or JRC detail. Raster transition areas use nominal projected pixel area and differ slightly from Earth Engine area statistics.

## Tools and data

Google Earth Engine, JavaScript (AI-assisted development), Sentinel-1 GRD, Sentinel-2 SR Harmonized, JRC Global Surface Water v1.4 and SRTM. Source datasets remain subject to their respective terms.

