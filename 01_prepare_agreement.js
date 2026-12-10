// HADEJIA FLOOD MAPPING 2024 - V3
// Run A, complete the asset export, then change PHASE to B and Run.
var PHASE = 'A';
var ASSET = 'projects/YOUR_PROJECT/assets/Hadejia_V3_agreement';
var CRS = 'EPSG:32632', T = [10,0,0,0,-10,0];
var grid = ee.Projection(CRS,T);
var aoi = ee.Geometry.Point([10.041,12.453]).buffer(10000);
var dates = ['2024-08-05','2024-08-17','2024-08-29'];
var names = ['aug05','aug17','aug29'];
var vis = {min:1,max:3,palette:['FFFF00','FFA500','0000FF']};
Map.centerObject(aoi,11);
Map.setOptions('SATELLITE');
function gridImage(i){return i.reproject(grid);}
function reduce(i){return i.reduceRegion({reducer:ee.Reducer.sum(),geometry:aoi,crs:CRS,crsTransform:T,maxPixels:1e9,tileScale:8});}
function area(mask,name){return ee.Image.pixelArea().multiply(mask.gt(0).unmask(0)).divide(1e6).rename(name);}
function stack(list){return ee.Image.cat(list);}
function valid(i){return i.mask().reduce(ee.Reducer.min()).gt(0).unmask(0);}
if(PHASE === 'A'){
  var sar = ee.ImageCollection('COPERNICUS/S1_GRD').filterBounds(aoi)
    .filterDate('2024-07-01','2024-09-01').filter(ee.Filter.eq('instrumentMode','IW'))
    .filter(ee.Filter.eq('resolution_meters',10)).filter(ee.Filter.eq('orbitProperties_pass','ASCENDING'))
    .filter(ee.Filter.eq('relativeOrbitNumber_start',59))
    .filter(ee.Filter.listContains('transmitterReceiverPolarisation','VV'))
    .filter(ee.Filter.listContains('transmitterReceiverPolarisation','VH')).select(['VV','VH']);
  var july = sar.filterDate('2024-07-01','2024-08-01');
  var daily = dates.map(function(d){var t=ee.Date(d);return sar.filterDate(t,t.advance(1,'day'));});
  var counts = ee.Dictionary.fromLists(['July'].concat(dates),[july.size()].concat(daily.map(function(c){return c.size();})));
  function smooth(i){var x=i.clip(aoi.buffer(100));return gridImage(x.focalMedian({radius:30,units:'meters'}).updateMask(x.mask())).copyProperties(i,['system:time_start']);}
  counts.evaluate(function(c,error){
    if(error || !c){print('Acquisition check failed',error);return;}
    print('Acquisition counts',c);
    if(Object.keys(c).some(function(k){return c[k]===0;})){print('STOP: missing acquisition');return;}
    var base=gridImage(july.map(smooth).median()).clip(aoi);
    var obs=daily.map(function(c){return gridImage(c.map(smooth).sort('system:time_start').mosaic()).clip(aoi);});
    var common=valid(base);obs.forEach(function(i){common=common.and(valid(i));});
    common=gridImage(common).clip(aoi).rename('common');
    var out=obs.map(function(i,j){var d=i.subtract(base);var vh=d.select('VH'),vv=d.select('VV');return vh.lte(-3).and(vv.lte(-2)).add(vh.lte(-4).and(vv.lte(-3))).add(vh.lte(-5).and(vv.lte(-4))).updateMask(common).rename(names[j]).toByte();});
    var image=stack(out.concat([common.toByte()])).set('acquisition_counts',counts);
    Export.image.toAsset({image:image,description:'Hadejia_V3_Prepare_Agreement',assetId:ASSET,region:aoi,crs:CRS,crsTransform:T,maxPixels:1e9,pyramidingPolicy:{'.default':'sample'}});
    print('Run the single asset export in Tasks. When COMPLETED, change PHASE to B.');
  });
}else if(PHASE === 'B'){
  var asset=ee.Image(ASSET);
  var common=asset.select('common');
  var a=asset.select('aug17');
  var water=gridImage(ee.Image('JRC/GSW1_4/GlobalSurfaceWater').select('occurrence').gte(90).unmask(0)).clip(aoi);
  var dem=ee.Image('USGS/SRTMGL1_003').select('elevation');
  var slope=gridImage(ee.Terrain.slope(dem)).clip(aoi);
  var refined=a.updateMask(water.not());
  var input=gridImage(refined.updateMask(slope.lte(5)));
  var binary=gridImage(input.gt(0).selfMask().toByte());
  var count=gridImage(binary.connectedPixelCount(16,true));
  var bands=[area(ee.Image.constant(1),'aoi_km2'),area(common,'common_km2'),area(water,'historical_water_km2')];
  names.forEach(function(n){var x=asset.select(n);[1,2,3].forEach(function(k){bands.push(area(x.gte(k),n+'_T'+k+'_km2'));});});
  function classes(i,p){bands.push(area(i,p+'_total'));[1,2,3].forEach(function(k){bands.push(area(i.eq(k),p+'_class'+k));});}
  classes(a,'original');classes(refined,'water');
  bands.push(area(a.gt(0).and(water),'water_excluded'));
  bands.push(area(refined.gt(0).and(slope.mask().unmask(0).not()),'unknown_slope'));
  [3,5,10].forEach(function(k){classes(refined.updateMask(slope.lte(k)),'slope'+k);bands.push(area(refined.gt(0).and(slope.gt(k)),'slope'+k+'_excluded'));});
  [4,8,16].forEach(function(k){var r=input.updateMask(count.gte(k));classes(r,'conn'+k);bands.push(area(binary.updateMask(count.lt(k)),'conn'+k+'_excluded'));Map.addLayer(r.selfMask(),vis,'17 August - minimum '+k+' pixels',false);});
  Map.addLayer(input.selfMask(),vis,'17 August - before connectivity',true);
  // One combined regional reduction; batch export rather than console evaluation.
  var stats=reduce(stack(bands));
  var row=ee.Feature(null,stats).set({analysis_crs:CRS,analysis_scale_m:10,selected_slope_deg:5});
  Export.table.toDrive({collection:ee.FeatureCollection([row]),description:'Hadejia_V3_Results',fileFormat:'CSV'});
  print('Run Hadejia_V3_Results in Tasks; upload the resulting CSV here.');
}else{print('PHASE must be A or B');}
