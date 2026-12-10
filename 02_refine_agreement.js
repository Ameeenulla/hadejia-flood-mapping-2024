/**********************************************************
 HADEJIA FLOOD MAPPING 2024
 STAGE 5E.1: CORRECTED FINAL REFINEMENT AND INTERNAL VERIFICATION
 Input: Existing Version 3 agreement asset
 Analysis grid: 10 m UTM Zone 32N
 Slope threshold: 5 degrees
 Minimum connectivity: 8 pixels
**********************************************************/
var ASSET = 'projects/YOUR_PROJECT/assets/Hadejia_V3_agreement';
var CRS = 'EPSG:32632';
var T = [10, 0, 0, 0, -10, 0];
var grid = ee.Projection(CRS, T);
var SLOPE = 5, MIN_PIXELS = 8, WATER = 90;
var centre = ee.Geometry.Point([10.041, 12.453]);
var aoi = centre.buffer(10000);
var preciseAOI = centre.buffer(10000, 1);
var asset = ee.Image(ASSET);
var common = binary(asset.select('common').eq(1));
// Require valid agreement observations on all three dates.
['aug05','aug17','aug29'].forEach(function(name) {
  common = common.and(binary(asset.select(name).mask().gt(0)));
});
var dates = ['2024-08-05','2024-08-17','2024-08-29'];
var names = ['aug05','aug17','aug29'];
Map.centerObject(aoi, 11);
Map.setOptions('SATELLITE');
function toGrid(image) { return image.reproject(grid); }
function reduce(image) {
  return image.reduceRegion({reducer: ee.Reducer.sum().unweighted(), geometry: aoi,
    crs: CRS, crsTransform: T, maxPixels: 1e9, tileScale: 8});
}
// Start with an entirely valid zero image. where() changes only pixels
// with a valid, nonzero test; fractional input masks cannot propagate.
function binary(image) {
  return toGrid(ee.Image.constant(0).toByte())
    .where(toGrid(image).gt(0), 1).toByte();
}
function area(mask, name) {
  return toGrid(ee.Image.pixelArea()).multiply(binary(mask)).divide(1e6).rename(name);
}
// 5E.1: Study area verification
var theoreticalArea = Math.PI * 10000 * 10000 / 1e6;
var geometryArea = aoi.area(1).divide(1e6);
var preciseArea = preciseAOI.area(1).divide(1e6);
// Unweighted sum includes pixels whose centres are in the original AOI.
// Pixel areas are evaluated on the fixed UTM grid; no fractional mask weighting.
var aoiStats = reduce(ee.Image.cat([
  area(ee.Image.constant(1), 'raster_km2'), area(common, 'common_km2')]));
var rasterArea = ee.Number(aoiStats.get('raster_km2'));
var commonArea = ee.Number(aoiStats.get('common_km2'));
var aoiVerification = ee.Feature(null, {
  theoretical_circle_km2: theoreticalArea,
  original_geometry_km2: geometryArea,
  precise_buffer_km2: preciseArea,
  raster_km2: rasterArea, common_km2: commonArea,
  geometry_raster_difference_km2: geometryArea.subtract(rasterArea),
  theoretical_geometry_difference_km2: ee.Number(theoreticalArea).subtract(geometryArea),
  common_coverage_percent: commonArea.divide(rasterArea).multiply(100),
  missing_common_km2: rasterArea.subtract(commonArea),
  area_method: 'unweighted pixel-centre sum on 10m UTM grid',
  analysis_crs: CRS, analysis_scale_m: grid.nominalScale()
});
// AOI audit is included in the consolidated statistics below.
// 5E.2: Historical water and terrain
var occurrence = ee.Image('JRC/GSW1_4/GlobalSurfaceWater').select('occurrence');
var permanentWater = binary(occurrence.gte(WATER));
// Missing JRC occurrence is treated as not confirmed persistent water.
var waterObserved = binary(occurrence.mask().gt(0));
var dem = ee.Image('USGS/SRTMGL1_003').select('elevation');
var slope = toGrid(ee.Terrain.slope(dem)).clip(aoi);
var slopeValid = binary(slope.mask());
var suitableSlope = binary(slope.lte(SLOPE));
var agreementVis = {min: 1, max: 3, palette: ['FFFF00','FFA500','0000FF']};
Map.addLayer(permanentWater.selfMask(), {palette:['00FFFF']}, 'Historically Persistent Water', false);
// 5E.3: Consistent refinement of all dates
function processDate(name, date) {
  var source = asset.select(name);
  var agreement = binary(source.gte(1)).add(binary(source.gte(2)))
    .add(binary(source.gte(3))).multiply(common).toByte();
  var original = binary(agreement.gt(0)).and(binary(ee.Image.constant(1).clip(aoi)));
  var waterExcluded = original.and(permanentWater);
  var afterWater = original.and(permanentWater.not());
  var slopeExcluded = afterWater.and(slopeValid).and(suitableSlope.not());
  var unknownSlope = afterWater.and(slopeValid.not());
  var afterSlope = toGrid(afterWater.and(suitableSlope));
  var count = toGrid(afterSlope.selfMask().toByte().connectedPixelCount(16, true));
  var connectivityRetained = binary(count.gte(MIN_PIXELS));
  var finalMask = afterSlope.and(connectivityRetained);
  var connectivityExcluded = afterSlope.and(connectivityRetained.not());
  var finalAgreement = toGrid(agreement.multiply(finalMask).updateMask(common.and(slopeValid)).clip(aoi).rename('agreement').toByte());
  var finalT1 = finalMask;
  var finalT2 = finalMask.and(agreement.gte(2));
  var finalT3 = finalMask.and(agreement.gte(3));
  var bands = ee.Image.cat([
    area(original,'original_km2'), area(original.and(waterObserved.not()),'jrc_missing_overlap_km2'), area(waterExcluded,'water_excluded_km2'),
    area(afterWater,'after_water_km2'), area(slopeExcluded,'slope_excluded_km2'),
    area(unknownSlope,'unknown_slope_km2'), area(afterSlope,'after_slope_km2'),
    area(connectivityExcluded,'connectivity_excluded_km2'), area(finalMask,'final_km2'),
    area(finalMask.and(agreement.eq(1)),'class1_km2'),
    area(finalMask.and(agreement.eq(2)),'class2_km2'),
    area(finalMask.and(agreement.eq(3)),'class3_km2'),
    area(finalT1,'final_T1_km2'), area(finalT2,'final_T2_km2'), area(finalT3,'final_T3_km2')]);
  var stats = reduce(bands);
  function n(key) { return ee.Number(stats.get(key)); }
  var waterError = n('original_km2').subtract(n('after_water_km2')).subtract(n('water_excluded_km2')).abs();
  var slopeError = n('after_water_km2').subtract(n('after_slope_km2')).subtract(n('slope_excluded_km2')).subtract(n('unknown_slope_km2')).abs();
  var connectivityError = n('after_slope_km2').subtract(n('final_km2')).subtract(n('connectivity_excluded_km2')).abs();
  var classError = n('final_km2').subtract(n('class1_km2')).subtract(n('class2_km2')).subtract(n('class3_km2')).abs();
  var tolerance = 0.000001;
  var pass = waterError.lt(tolerance).and(slopeError.lt(tolerance)).and(connectivityError.lt(tolerance)).and(classError.lt(tolerance));
  var row = ee.Feature(null, stats).set(aoiVerification.toDictionary()).set({date:date, analysis_crs:CRS, analysis_scale_m:10,
    slope_threshold_deg:SLOPE, minimum_connected_pixels:MIN_PIXELS, minimum_patch_area_m2:MIN_PIXELS*100,
    water_balance_error_km2:waterError, slope_balance_error_km2:slopeError,
    connectivity_balance_error_km2:connectivityError, class_balance_error_km2:classError,
    final_percent_of_common_area:n('final_km2').divide(commonArea).multiply(100),
    internal_verification:ee.Algorithms.If(pass,'PASS','REVIEW')});
  Map.addLayer(finalAgreement.selfMask(),agreementVis,date+' Refined Flood Agreement',false);
  Map.addLayer(connectivityExcluded.selfMask(),{palette:['FF0000']},date+' Connectivity Exclusions',false);
  return {row:row, agreement:finalAgreement};
}
// 5E.4: Process three observation dates
var results = [];
names.forEach(function(name,index){results.push(processDate(name,dates[index]));});
var summary = ee.FeatureCollection(results.map(function(result){return result.row;}));
Export.table.toDrive({collection:summary,description:'Hadejia_5E1_Verified_Statistics',fileFormat:'CSV'});
// 5E.5: Raster export: 0=no detection, 1-3=agreement, 255=no data
var finalRaster = ee.Image.cat(results.map(function(result,index){return result.agreement.unmask(255,false).rename(names[index]).toByte();}));
Export.image.toDrive({image:finalRaster,description:'Hadejia_5E1_Refined_Agreement',region:aoi,crs:CRS,crsTransform:T,maxPixels:1e9,fileFormat:'GeoTIFF',formatOptions:{noData:255}});
// Map legend
var legend = ui.Panel({style:{position:'bottom-left',padding:'8px'}});
legend.add(ui.Label({value:'Refined Flood Agreement',style:{fontWeight:'bold',fontSize:'14px'}}));
function legendRow(color,label){return ui.Panel({widgets:[ui.Label({style:{backgroundColor:'#'+color,padding:'8px',margin:'0 8px 4px 0'}}),ui.Label(label)],layout:ui.Panel.Layout.Flow('horizontal')});}
legend.add(legendRow('FFFF00','One threshold'));
legend.add(legendRow('FFA500','Two thresholds'));
legend.add(legendRow('0000FF','Three thresholds'));
legend.add(ui.Label('Slope: 5 degrees'));
legend.add(ui.Label('Minimum patch: 800 m2'));
legend.add(ui.Label('Analysis grid: 10 m'));
Map.add(legend);
print('STAGE 5E.1 READY: Run only Hadejia_5E1_Verified_Statistics first.');
print('Keep GeoTIFF pending until CSV review.');
