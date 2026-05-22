# 宜搭智能定位组件 PRD

## 版本信息
- **版本**：V1.0
- **创建日期**：2026-05-22
- **状态**：MVP 开发中

## 一、MVP 范围与版本边界

### V1 必做
- 浏览器原生 Geolocation API 定位（H5/PC 通用）
- 高德地图 Web API 逆地理编码（坐标 → 结构化地址）
- 高德地图 Web API 地理编码（地址搜索 → 坐标）
- 高德地图 JS SDK 交互式地图选点（可选项，需 API Key）
- 定位结果自动映射至宜搭地址标准模型（省/市/区/街道/详细地址/经度/纬度/adcode）
- 手动地址搜索与候选列表选择
- 手动输入经纬度辅助定位
- 多 Provider 插件化架构（支持扩展其他地图服务商）
- 降级策略：第三方地图不可用时回退浏览器原生定位

### V1 不做
- 菜鸟地图 SDK 直接集成（预留接口，待后续）
- 离线地图选点
- PC 端 IP 定位精度提升
- 地址历史记录与收藏

### V2 候选
- 腾讯地图 / 百度地图 Provider
- 菜鸟物流地址库对接
- 批量地址解析
- 定位历史自动保存

## 二、目标用户与权限
| 角色 | 入口 | 可执行操作 |
|------|------|-----------|
| 表单填写者 | 宜搭表单中的定位组件 | 获取当前位置、搜索地址、地图选点 |
| 应用管理员 | 宜搭页面配置 | 配置地图 API Key、选择默认 Provider |

## 三、核心用户旅程
1. **自动定位**：用户打开表单 → 组件自动尝试获取当前位置 → 实时返回结构化地址
2. **搜索定位**：用户在搜索框输入地址关键词 → 调用地图 POI 搜索 → 展示候选列表 → 选择确认 → 回填地址
3. **地图选点**：用户点击"地图选点"→ 加载交互式地图 → 拖拽/点击选择位置 → 确认 → 回填地址
4. **手动输入**：地图服务不可用 → 自动降级至浏览器原生定位 → 或手动输入经纬度

## 四、数据模型
### 定位输出字段（映射至宜搭 AddressField）
| 字段 | 类型 | 说明 | 宜搭映射字段 |
|------|------|------|-------------|
| province | String | 省/直辖市 | addressField.province |
| city | String | 市 | addressField.city |
| district | String | 区/县 | addressField.district |
| street | String | 街道/镇 | addressField.street |
| address | String | 详细地址 | addressField.address |
| longitude | Number | 经度 | addressField.lng |
| latitude | Number | 纬度 | addressField.lat |
| adcode | String | 行政区域编码 | addressField.adcode |
| addressPath | String | 完整路径 | addressField.fullPath |

## 五、Provider 插件架构
```
Provider Interface:
  - name: String           // Provider 名称
  - geolocate()            // 获取当前位置
  - search(keyword)        // 搜索地址
  - reverseGeocode(lng, lat) // 逆地理编码
  - pickOnMap(container)   // 交互式地图选点（可选）
  - normalize(result)      // 标准化为 AddressModel
```

## 六、降级策略
| 优先级 | 策略 | 触发条件 |
|--------|------|----------|
| P0 | 高德地图 Web API | API Key 已配置 |
| P1 | 浏览器原生 Geolocation + 高德逆地理编码 | 浏览器支持 Geolocation |
| P2 | 浏览器原生 Geolocation 基础坐标 | 高德 API 不可用 |
| P3 | 手动输入 | 所有自动定位失败 |

## 七、交互与验收标准
- [ ] 页面加载 3 秒内完成自动定位（有缓存时 < 1s）
- [ ] 地址搜索响应 < 2s，展示前 10 条候选
- [ ] 地图选点拖拽流畅，确认后 1s 内回填
- [ ] 降级切换对用户无感知，仅 toast 提示
- [ ] 移动端适配：按钮高度 ≥ 36px，地图容器自适应
- [ ] 所有 API 调用有超时和错误处理

## 八、OpenYida 落地约束
- 页面源码：`project/pages/src/location-picker.oyd.jsx`
- Schema 缓存：`.cache/location-picker-schema.json`
- 发布前执行：`openyida check-page` + `openyida compile`
- 遵循 yida-custom-page 全部编码规范
