# 热浪之下，城市如何纳凉？

> 中国科学院大学《现代地图学》课程实践作品  
> 中国城市热环境与清凉资源空间公平性 WebGIS

[在线访问地图](https://why082304.github.io/urban-climate-atlas/)

作者：`王昊宇 / 202618006010056 / 中科院地理所`

## 项目概述

夏季地表温度不只表现为“哪里更热”，还与人口暴露、城市内部差异和绿色空间分布有关。本项目以中国城市中心为观察单元，将多源遥感、人口栅格、城市形态和土地覆盖数据组织为一套可探索的三维互联网地图，关注城市热环境与清凉资源的空间差异。

## 地图内容

- 全国城市中心的夏季昼间、夜间地表温度与城市内部温差；
- 城市群之间的人口加权热环境差异；
- 高温暴露人口及其占比；
- 林、灌、草覆盖率与人均清凉空间；
- 综合优先关注指数；
- 15 个重点城市样区的约 1 km 网格细节；
- 2000、2005、2010、2015、2020 年历史温度节点与 2023—2025 年近期统计；
- NASA MODIS Terra 近实时地表温度影像叠加层。

## 交互设计

- CesiumJS 三维地球，支持旋转、平移和缩放；
- 五个地图故事章节：热环境、城市群、人口暴露、绿色空间和适应优先区；
- 城市、城市群和重点样区搜索；
- 城市悬停、点击、排行榜定位和样区细节浏览；
- 年份滑块、昼夜切换、底图切换和实时温度图层开关；
- 图例随章节指标变化，显示颜色方向与单位；
- 地图右上角显示鼠标所在位置的经纬度。

## 数据来源

| 数据 | 来源 | 用途 |
|---|---|---|
| 城市中心与城市形态 | [JRC GHS-UCDB](https://human-settlement.emergency.copernicus.eu/ghs_ucdb_2024.php) | 全国统计单元与城市背景 |
| 地表温度 | [NASA MODIS Terra](https://modis.gsfc.nasa.gov/)、[NASA GIBS](https://nasa-gibs.github.io/gibs-api-docs/) | 昼夜温度与历史节点 |
| 人口栅格 | [WorldPop](https://www.worldpop.org/) | 人口加权温度与高温暴露 |
| 土地覆盖 | [ESA WorldCover](https://esa-worldcover.org/) | 绿色空间指标 |
| 公园面 | [OpenStreetMap](https://www.openstreetmap.org/) | 样区公园邻近属性 |
| 地名辅助 | [GeoNames](https://www.geonames.org/) | 中文标注与地名核对 |
| 在线底图 | [Esri](https://www.arcgis.com/)、[OpenStreetMap](https://www.openstreetmap.org/) | 地理背景与定位 |

完整的数据时相、坐标、单位、处理规则和许可信息见 [DATA.md](DATA.md)。

## 本地运行

项目需要通过 HTTP 服务打开，不能直接双击 `index.html`。Windows 可双击 `start.bat`，或运行 `./start-server.ps1`；macOS/Linux 可运行 `python3 -m http.server 8765`，然后访问 `http://127.0.0.1:8765`。

## GitHub Pages

将当前目录中除 `dist/` 外的现行文件上传到仓库根目录，在 `Settings → Pages` 中选择 `main` 分支和 `/ (root)`。入口文件为 `index.html`。

## 使用边界

1. 地表温度是卫星观测的地表状态，不等同于近地面气温。
2. NASA 实时图层属于近实时影像，存在观测和发布延迟，并受云层影响。
3. 全国城市统计与重点城市样区属于不同空间尺度，样区结果不应直接外推到全国。
4. 样区网格的部分经纬度为近似定位，不用于精确测量。
5. 地图依赖 Cesium、Esri 和 NASA GIBS 等外部网络服务。

## 课程提交

本项目用于现代地图学互联网制图课程作业，展示多源数据组织、三维地图表达、图层控制、地图故事和 GitHub Pages 发布流程。
