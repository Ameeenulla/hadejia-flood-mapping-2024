// Hadejia Stage 6: independent optical proxy comparison, 17 August 2024.
// One CSV task. No changes to the existing asset.
var aoi=ee.Geometry.Point([10.041,12.453]).buffer(10000);
var crs='EPSG:32632', t=[10,0,0,0,-10,0];
var grid=ee.Projection(crs,t);
var asset=ee.Image('projects/YOUR_PROJECT/assets/Hadejia_V3_agreement');
function bin(x){return ee.Image.constant(0).toByte().reproject(grid).where(x.reproject(grid).gt(0),1);}
var common=bin(asset.select('common').eq(1));
['aug05','aug17','aug29'].forEach(function(n){common=common.and(bin(asset.select(n).mask().gt(0)));});
var slope=ee.Terrain.slope(ee.Image('USGS/SRTMGL1_003').select('elevation')).reproject(grid);
var permanent=bin(ee.Image('JRC/GSW1_4/GlobalSurfaceWater').select('occurrence').gte(90));
var domain=common.and(bin(slope.mask().gt(0))).and(bin(ee.Image.constant(1).clip(aoi)));
var pre=bin(asset.select('aug17').gt(0)).and(domain).and(permanent.not()).and(bin(slope.lte(5))).reproject(grid);
var pred=pre.and(bin(pre.selfMask().toByte().connectedPixelCount(16,true).gte(8))).rename('sar');
// Optical water proxy: MNDWI > 0, at native SWIR resolution (20 m).
// SCL clear land/water classes only; exclude cloud, shadow, snow and unclassified.
var s2=ee.ImageCollection('COPERNICUS/S2_SR_HARMONIZED').filterBounds(aoi);
function optical(im){
 var scl=im.select('SCL');
 var clear=scl.eq(4).or(scl.eq(5)).or(scl.eq(6));
 var g=im.select('B3').reduceResolution({reducer:ee.Reducer.mean(),maxPixels:16}).reproject(im.select('B11').projection());
 var s=im.select('B11');
 return g.subtract(s).divide(g.add(s)).updateMask(g.add(s).gt(0)).updateMask(clear).rename('mndwi').copyProperties(im,['system:time_start']);
}
// July clear-observation median, independent of SAR and JRC.
var empty=ee.Image.constant(0).rename('mndwi').updateMask(ee.Image.constant(0));
var july=s2.filterDate('2024-07-01','2024-08-01').map(optical).merge(ee.ImageCollection.fromImages([empty])).median();
function sum(im){return im.reduceRegion({reducer:ee.Reducer.sum().unweighted(),geometry:aoi,crs:crs,crsTransform:t,maxPixels:1e9,tileScale:8});}
var total=ee.Number(sum(domain.rename('n')).get('n'));
var target=ee.Date('2024-08-17');
// One row per calendar day, including days without imagery. Never merge dates.
var rows=ee.List.sequence(-3,3).map(function(offset){
 var day=target.advance(ee.Number(offset),'day');
 var scenes=s2.filterDate(day,day.advance(1,'day'));
 var post=scenes.map(optical).merge(ee.ImageCollection.fromImages([empty])).mosaic();
 // Empty fallback is fully masked, so it cannot overwrite valid observations.
 var valid=domain.and(bin(july.mask().gt(0))).and(bin(post.mask().gt(0)));
 var ref=bin(july.lte(0)).and(bin(post.gt(0)));
 var counts=sum(ee.Image.cat([valid.rename('valid'),valid.and(pred).and(ref).rename('tp'),valid.and(pred).and(ref.not()).rename('fp'),valid.and(pred.not()).and(ref).rename('fn'),valid.and(pred.not()).and(ref.not()).rename('tn')]));
 return ee.Feature(null,counts).set({date:day.format('YYYY-MM-dd'),offset_days:offset,scene_count:scenes.size(),july_scene_count:s2.filterDate('2024-07-01','2024-08-01').size(),domain_pixels:total,clear_comparison_percent:ee.Number(counts.get('valid')).divide(total.max(1)).multiply(100),reference:'July non-water to event water; MNDWI > 0; optical proxy, not ground truth'});
});
Export.table.toDrive({collection:ee.FeatureCollection(rows),description:'Hadejia_Stage6_Optical_Comparison',fileFormat:'CSV'});
Map.centerObject(aoi,11);
Map.addLayer(pred.selfMask().clip(aoi),{palette:['0000ff']},'17 August refined SAR');
print('Run only Hadejia_Stage6_Optical_Comparison. Upload CSV.');
