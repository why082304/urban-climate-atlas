# 数据来源与指标说明

## 阅读范围

全国长期温度节点为 2000、2005、2010、2015、2020 年，当前空间公平性指标使用 2023—2025 年的三个夏季。历史节点仅用于比较昼间/夜间地表温度，不叠加人口暴露、绿色空间或综合优先指数。全国统计单元采用 JRC 根据居住密度与空间连续性识别的 1,995 个城市中心。广深连绵区跨越多个行政市，广州和深圳在该中心内分别设精细样区。温度反映卫星过境时的地表状态，与气温、体感和健康结局有不同含义。

| 数据 | 时相、分辨率、坐标与单位 | 本作业的处理 | 署名、许可与来源 |
|---|---|---|---|
| 中国地图对开横版 | 外交部 2026 年 7 月发布页面；原件 10336 × 7257 像素；原图载 GS(2021)5448号 | 保存含图框、南海诸岛附图、重要岛屿与审图号的完整原件。显示版等比例压缩。根据原图经纬网拟合专题层位置，所有指标独立于图纸定位计算 | 自然资源部监制，外交部发布。标准地图按发布方使用要求使用。[原件下载页](https://www.mfa.gov.cn/ziliao_674904/zgdt/202607/t20260722_11989560.shtml) |
| Terra MODIS 月度昼夜地表温度 | 2021—2025 年的 6、7、8 月；GIBS 月度 Day / Night 可视化服务；WGS84 请求网格 0.05°；K 转 °C | 保存精确匹配官方色表的非透明像元，以区间中点换算温度。排除开端、末端宽区间和无法匹配色值的像元。三个月均有效才计算等权夏季均值 | NASA EOSDIS GIBS、MODIS Science Team。NASA 开放地球观测数据。[服务能力](https://gibs.earthdata.nasa.gov/wmts/epsg4326/best/1.0.0/WMTSCapabilities.xml) · [官方色表](https://gibs.earthdata.nasa.gov/colormaps/v1.3/MODIS_Land_Surface_Temp.xml) |
| Terra MOD11A2 | 同期；8 天合成，名义 1 km；MODIS 正弦等积投影，实测像元边长约 926.6 m；原始 DN | 每城提取 17 × 17 样区，分别读取昼夜 LST 和对应 QC。有效原值乘 0.02 再减 273.15 得到 °C | NASA LP DAAC、ORNL DAAC；MODIS 数据可再使用。[产品与质量位](https://developers.google.com/earth-engine/datasets/catalog/MODIS_061_MOD11A2) · [子集服务](https://modis.ornl.gov/data/modis_webservice.html) |
| WorldPop 中国人口 | 2020 年 unconstrained，约 1 km 的聚合人口产品；WGS84 经纬度；人/像元 | 全国按原网格中心与城市中心边界叠加。样区按面积交叠分摊人口至 MODIS 网格，使用 sum 重采样。密度背景聚合 6 × 6 个原像元后除以有效地表面积 | WorldPop，University of Southampton；CC BY 4.0。[原始 GeoTIFF](https://data.worldpop.org/GIS/Population/Global_2000_2020_1km/2020/CHN/chn_ppp_2020_1km_Aggregated.tif) |
| GHS-UCDB R2024A v1.2 | 2025 城市形态范围；World Mollweide 等积坐标 ESRI:54009；面积 km²。GHSL 2020 年人口单位为人 | 全国形态边界固定，避免五次统计因边界变化产生差异。城市人口密度采用 GHSL 2020 年人口除以城市中心总面积 | European Commission, Joint Research Centre；按欧盟再利用条款署名。[数据说明](https://human-settlement.emergency.copernicus.eu/ghs_ucdb_2024.php) · [本次版本](https://jeodpp.jrc.ec.europa.eu/ftp/jrc-opendata/GHSL/GHS_UCDB_GLOBE_R2024A/GHS_UCDB_GLOBE_R2024A/V1-2/) |
| 全国绿地背景 | UCDB 土地覆盖主题，Copernicus Global Land Cover 2019，原分类约 100 m；城市中心分区统计为公顷 | 合计灌丛、草本和开闭林地面积（020、030、111–116、121–126），换算后除以城市中心面积或 GHSL 2020 年人口 | Copernicus Land Monitoring Service、JRC。字段说明见上述 UCDB 压缩包内的数据字典。 |
| 样区土地覆盖 | ESA WorldCover 2021 v200，WGS84，10 m，类别编码 | 原始分类按面积聚合至 MODIS 像元。林、灌、草取 10、20、30，永久水体取 80。样区底图使用相同产品的分类概览 | © ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium，CC BY 4.0。[数据与许可](https://esa-worldcover.org/en/data-access) |
| 公园面 | OpenStreetMap 动态数据，2026-12-02 获取；WGS84 矢量面；精度随绘制情况变化 | 通过 Esri 镜像分页获取样区及外围的 leisure=park 面，排除明确标记 private 或 no 的记录。面积采用本地 Lambert 方位等积投影；距离采用以样区为中心的方位等距投影 | © OpenStreetMap contributors，ODbL 1.0。[服务条目](https://www.arcgis.com/home/item.html?id=1dc17bdb92e8426baac5d7fa66350a9b) · [许可](https://www.openstreetmap.org/copyright)。去重后的查询结果独立保存在 data/osm-parks.geojson.gz。 |
| 辅助地名 | GeoNames 地名点，2026-12-02 获取；WGS84；经纬度 | 以同名匹配及距离限制辅助中文名和省级归属。成功归属 1,222 个城市中心，其余 773 个留在“待核实”。中华全国底图使用外交部原图 | GeoNames，CC BY 4.0。[公开地名库](https://download.geonames.org/export/dump/) |

## 全国计算

1. 温度背景请求范围是 73°E—136°E、17°N—54°N，保留邻国陆地以提供连续地理背景。南海附图保持原图地理内容。全国城市统计限定在入选城市中心，直方图统计城市中心数。
2. 以 WorldPop 网格作积分支撑，通过网格中心判断是否在城市中心多边形内，匹配所在的 0.05° 温度格。面积平均温度使用纬度余弦作面积权重。面积有效覆盖低于 70% 时标缺测。量化地图生产会带来近似误差，表格小数用于复核计算。
3. 人口加权温度等于有效像元温度乘人口之和除以有效人口之和。高温阈值选白天 35°C、夜间 25°C，表示夏季平均地表处于较热状态的筛选条件。暴露人数为达到阈值网格的人口和，占比以温度、人口都有值的网格人口为分母。温度面积覆盖及联立有效网格计数比例均须达到 70%。暴露变化反映固定人口分布下的热环境变化。
4. 城市内部温差采用城市内温度 P90−P50，以城市内约 1 km 的支撑网格取经验分位数。至少需要四个不同的有效温度源网格。此项描述内部热端差异；统一的城乡参照区热岛强度仍待测定。
5. 综合优先关注指数使用内部温差、暴露比例、人均林灌草面积反向得分。每个年份、昼夜分别在三项均有值的全国样本内归一为 0—100 百分位秩，并列取平均秩。默认权重 0.40、0.35、0.25。另提供等权与绿色优先（0.25、0.25、0.50）两组方案。超出资料覆盖范围的城市显示缺测。以地图分级表示关注程度。
6. 七大城市群展示指定重点城市对应的城市中心，每组用有效样本等权平均，图表标注有效/入选数。它们代表选定样本，尚不足以估计整个城市群或各省的全域均值。行政市与形态城市的差异尤其影响广深、苏锡等连绵建成区。

## 重点城市

- 选取合成起始日在 6—8 月内的 MOD11A2 时间片。末期可能延伸到 9 月初。原值 ≥7500，QC 的 0–1 位为 0 或 1、2–3 位为 0、6–7 位 ≤1。该组合保留有温度、数据质量良好且产品标记 LST 误差 ≤2 K 的观测。每格至少三个合成期才求平均。云遮挡和合成时间不同会改变有效样本；得到的是晴空观测条件下的夏季概况。
- 样区显示范围以地图定位点为中心。淡色格位于对应 GHSL 城市中心以外。广州和深圳分别取样，全国排名共用广深城市中心。点击网格可读取实际温度、人口、林灌草、水体和公园信息。
- 空间可达性取像元中心到最近收录公园面的最短直线距离，公园内为零。它受 OSM 制图覆盖、公众开放状态及入口位置影响。本版本没有完整路网步行时间。公园数据晚于温度年份，作为固定的现状资源参照。
- 样区“高温少绿”使用有常住人口、达到昼/夜温度阈值且林灌草覆盖率低于 20% 三个条件。这个二元观察规则与全国城市中心综合指数在尺度和算法上不同。植被面积也包含居民无法进入的地块。个体活动、收入、年龄及健康信息未纳入分析。

## 版图和发布状态

全国地图始终取自外交部原件，保留附图与地名。温度、人口、公园及研究样区为独立叠加层。原图的审图号对应原件；本课程专题成图尚未取得单独审图号，当前交付为本地作业版。点击页面“数据与方法”可打开原件，对照藏南、阿克赛钦、台湾、南海诸岛、钓鱼岛和赤尾屿等位置。公开发布须结合成图用途核查审核要求。[公开地图内容表示规范](https://www.fmprc.gov.cn/web/wjb_673085/zzjg_673183/bjhysws_674671/bhflfg/dtdmxgfl/202303/P020230313585504979937.pdf)



---

## Digital Globe front-end notes (Cesium edition)

The current `index.html` uses CesiumJS to render a 3D globe. The globe's visual basemap uses Esri World Imagery satellite tiles with provider attribution. It is a global browsing layer, not a replacement for the original Chinese standard-map source. The original `data/china.jpg` is retained unchanged in the project.

National city columns are positioned using the longitude and latitude fields in `data/centres.js`. Their color represents the selected metric class; their height represents normalized metric intensity; their footprint radius is scaled by the existing population attribute. These are thematic 3D symbols, not buildings, elevation or terrain.

The original detailed city sample grids do not contain an independent longitude/latitude coordinate for every cell. The globe view therefore places the grid cells around each sample city's centre using the original grid-array row/column basis and an approximate 1 km spacing. This is an interaction-oriented location approximation only. It must not be used for precision measurement, navigation, or boundary claims.


## Globe Edition display policy (revision)

- The Globe front end uses Esri World Imagery satellite tiles, which do not embed romanized/English place labels. City labels are separately rendered in Chinese from `data/centres.js`.
- The source contains 1,995 GHSL city-centre records. 966 records have Latin-only names and no verified Chinese name in the current source join. To avoid inventing translations, those records are not rendered or ranked in the Chinese interface. The visible sample is limited to records whose source `name` contains Chinese characters.
- For the active year, day/night selection, and selected metric, a city is drawn only when that metric has a finite value. Missing observations are not represented by black/gray placeholder columns or points and do not enter the ranking.
- In city detail mode, grid cells are drawn only when the selected grid metric has a finite value. The valid grid count is shown in the detail toolbar.
- The story panel summarizes the currently available sample and explicitly states the relevant metric definition and limitations. The city-group comparison remains an equal-weight average of the available representative city-centre samples, not a complete city-group census.


### 中文显示与缺测过滤说明（本次前端修订）

原始城市中心表仍完整保留 1,995 条记录以便追溯。当前中文界面只使用名称字段中已有汉字的 1,029 条记录；其余 966 条拉丁字母名称无法从本次数据连接中核验中文名，因此不进行机器翻译，也不在地球、城市排名和城市群样本图表中显示。为保持原始统计口径，综合指数百分位秩的归一化仍基于原始 1,995 条记录中三项指标齐全的样本计算；仅在前端显示和排名列表中隐藏无中文地名的记录。

地球底图使用 Esri World Imagery 卫星影像，不叠加拼音/英文地名注记；城市标签只来自上述中文名称记录。对于当前年份、昼夜和专题指标缺测的城市，不绘制点、柱体或重点样区光环。城市精细视图中，当前网格指标缺测的格网也不绘制。

地图故事共五章：热环境全景、城市群差异、人口热暴露、绿色空间、适应优先区。故事卡片中的样本数与代表性城市根据当前筛选条件和有效数据动态更新；自动讲述会逐章切换地图指标与相机视角。


### V5 底图服务修订

原 V4 使用 CARTO Voyager no-labels 瓦片。CARTO 官方现要求外部应用在瓦片 URL 中提供免费的 Basemaps API Key；无密钥请求会返回 ‘API KEY REQUIRED’ 水印。因此 V5 改用 Esri World Imagery MapServer 卫星影像瓦片，并保留 Esri、Vantor、Earthstar Geographics 与 GIS User Community 来源署名。底图仅用于浏览，不作为本项目温度分析的输入数据。

## 地名核对更新（2026-12-03）
原始名称保存在 data/centres-before-names.json。GeoNames 中文别名按原名与 15 km 内坐标匹配，另以 Sanotsu/regional-coordinates-of-China 的中文行政名称及 12 km 内坐标交叉核对。后者为历史行政地名资料，坐标来自百度地理编码，距离仅用于粗略消歧。匹配失败的记录使用明确注明的最近中文地点描述，不视为正式名称确认。全部变更附来源链接与距离，见 data/地名核对记录.csv。本节取代上文仅显示 1,029 个样本的历史说明。


此次补全中，857 条采用中文行政地名及邻近坐标交叉匹配，13 条采用 GeoNames 原名和附近中文别名，96 条保留明确注明的附近地点描述。自动匹配采用历史资料，仍可能受到行政区划变化及同音异字影响。地图中的核验状态供读者判断；尚不能将全部补全条目视为逐条人工确认的现行标准地名。


## 可切换地形背景
新增 Esri World Hillshade 在线晕渲，服务地址 https://server.arcgisonline.com/ArcGIS/rest/services/Elevation/World_Hillshade/MapServer 。该服务为地形背景图像，专题计算仍采用原始研究数据。卫星与低饱和影像共用 Esri World Imagery；简洁背景使用本地纯色地球。

