// ============================================================
// 宜搭智能定位组件 - Smart Location Picker
// 功能：多地图服务商集成、自动定位、地址搜索、地图选点
// 版本：V1.0
// 文件：project/pages/src/location-picker.oyd.jsx
// ============================================================

// ── 配置常量 ────────────────────────────────────────────────
// 高德地图 Web API Key（管理员可替换，也可通过 URL 参数传入）
var AMAP_WEB_KEY = '';
// 高德地图 JS SDK Key（用于交互式地图选点，可选）
var AMAP_JS_KEY = '';
// 逆地理编码 API 地址
var AMAP_REGEO_URL = 'https://restapi.amap.com/v3/geocode/regeo';
// POI 搜索 API 地址
var AMAP_PLACE_URL = 'https://restapi.amap.com/v3/place/text';
// IP 定位 API 地址
var AMAP_IP_URL = 'https://restapi.amap.com/v3/ip';
// Tailwind CDN
var TAILWIND_CDN = 'https://g.alicdn.com/code/lib/tailwindcss-browser/0.0.0-insiders.fed6c6a/index.global.min.js';

// ── 地址标准化模型 ─────────────────────────────────────────
// 输出字段映射到宜搭 AddressField 标准模型
var AddressModel = {
  province: '',    // 省
  city: '',        // 市
  district: '',    // 区/县
  street: '',      // 街道/镇
  address: '',     // 详细地址
  longitude: 0,    // 经度
  latitude: 0,     // 纬度
  adcode: '',      // 行政区域编码
  addressPath: '', // 完整路径
};

// ── 状态管理 ────────────────────────────────────────────────
var _customState = {
  // 定位结果
  location: {
    province: '',
    city: '',
    district: '',
    street: '',
    address: '',
    longitude: 0,
    latitude: 0,
    adcode: '',
    addressPath: '',
  },
  // 搜索相关
  searchKeyword: '',
  searchResults: [],
  searchLoading: false,
  searchError: '',
  // 定位状态
  locating: false,
  locateError: '',
  // 地图选点
  mapVisible: false,
  mapLoading: false,
  // 当前 Provider
  currentProvider: '',
  // 手动输入模式
  manualMode: false,
  manualLng: '',
  manualLat: '',
  // UI 状态
  toastMessage: '',
  toastType: 'info',
  // 已初始化
  initialized: false,
  timestamp: 0,
};

// ── 工具函数 ────────────────────────────────────────────────

export function getCustomState(key) {
  if (key) {
    if (typeof _customState[key] === 'object' && _customState[key] !== null) {
      return _.cloneDeep(_customState[key]);
    }
    return _customState[key];
  }
  return _.cloneDeep(_customState);
}

export function setCustomState(newState) {
  Object.keys(newState).forEach(function (k) {
    _customState[k] = newState[k];
  });
  this.forceUpdate();
}

export function forceUpdate() {
  _customState.timestamp = new Date().getTime();
  this.setState({ timestamp: _customState.timestamp });
}

// ── Toast 提示 ──────────────────────────────────────────────
export function showToast(title, type) {
  _customState.toastMessage = title;
  _customState.toastType = type || 'info';
  this.forceUpdate();
  var self = this;
  setTimeout(function () {
    _customState.toastMessage = '';
    self.forceUpdate();
  }, 3000);
}

// ── 获取 API Key（优先 URL 参数 > 配置常量 > 默认空）───────
export function getApiKey() {
  var urlParams = this.state && this.state.urlParams ? this.state.urlParams : {};
  var key = urlParams.amapKey || AMAP_WEB_KEY || '';
  return key;
}

// ── Provider 接口定义 ───────────────────────────────────────
// 所有地图服务商 Provider 需实现以下方法：
//   name: 名称
//   geolocate(): Promise<Location>
//   search(keyword): Promise<Array<Location>>
//   reverseGeocode(lng, lat): Promise<Location>
//   normalize(rawData): Location

// ── Provider 1：高德地图 Web API Provider ───────────────────
var GaodeProvider = {
  name: '高德地图',
  key: '',
};

export function createGaodeProvider(apiKey) {
  var p = _.cloneDeep(GaodeProvider);
  p.key = apiKey;
  return p;
}

// 高德 IP 定位
export function gaodeIPLocate(provider) {
  var self = this;
  return fetch(AMAP_IP_URL + '?key=' + provider.key)
    .then(function (res) { return res.json(); })
    .then(function (data) {
      if (data.status === '1') {
        var loc = _.cloneDeep(AddressModel);
        loc.province = data.province || '';
        loc.city = data.city || '';
        loc.adcode = data.adcode || '';
        if (data.rectangle) {
          var center = data.rectangle.split(';')[0].split(',');
          loc.longitude = parseFloat(center[0]) || 0;
          loc.latitude = parseFloat(center[1]) || 0;
        }
        loc.addressPath = [loc.province, loc.city].filter(function(v){return !!v;}).join('/');
        return loc;
      }
      throw new Error('IP 定位失败：' + (data.infocode || '未知错误'));
    });
}

// 高德逆地理编码
export function gaodeReverseGeocode(provider, lng, lat) {
  var self = this;
  var url = AMAP_REGEO_URL + '?key=' + provider.key
    + '&location=' + lng + ',' + lat
    + '&extensions=all&output=JSON';
  return fetch(url)
    .then(function (res) { return res.json(); })
    .then(function (data) {
      if (data.status === '1' && data.regeocode) {
        var comp = data.regeocode.addressComponent;
        var loc = _.cloneDeep(AddressModel);
        loc.province = comp.province || '';
        loc.city = (comp.city && comp.city.length > 0) ? comp.city : comp.province;
        loc.district = comp.district || '';
        loc.street = (comp.streetNumber && comp.streetNumber.street) || comp.township || '';
        loc.address = data.regeocode.formatted_address || '';
        loc.longitude = lng;
        loc.latitude = lat;
        loc.adcode = comp.adcode || '';
        var parts = [loc.province, loc.city, loc.district, loc.street].filter(function(v){return !!v;});
        loc.addressPath = parts.join('/');
        return loc;
      }
      throw new Error('逆地理编码失败');
    });
}

// 高德地址搜索（POI 搜索）
export function gaodeSearch(provider, keyword) {
  var self = this;
  var url = AMAP_PLACE_URL + '?key=' + provider.key
    + '&keywords=' + encodeURIComponent(keyword)
    + '&offset=10&output=JSON';
  return fetch(url)
    .then(function (res) { return res.json(); })
    .then(function (data) {
      if (data.status === '1' && data.pois && data.pois.length > 0) {
        return data.pois.map(function (poi) {
          var loc = _.cloneDeep(AddressModel);
          loc.province = poi.pname || '';
          loc.city = poi.cityname || '';
          loc.district = poi.adname || '';
          loc.address = poi.name || '';
          loc.addressPath = [loc.province, loc.city, loc.district].filter(function(v){return !!v;}).join('/') + ' ' + (poi.address || '');
          var locSplit = (poi.location || '').split(',');
          loc.longitude = parseFloat(locSplit[0]) || 0;
          loc.latitude = parseFloat(locSplit[1]) || 0;
          loc.adcode = poi.adcode || '';
          return loc;
        });
      }
      return [];
    });
}

// ── Provider 2：浏览器原生 Geolocation Provider（降级）───────
var BrowserProvider = {
  name: '浏览器定位',
};

export function createBrowserProvider() {
  return _.cloneDeep(BrowserProvider);
}

export function browserGeolocate() {
  return new Promise(function (resolve, reject) {
    if (!navigator.geolocation) {
      reject(new Error('浏览器不支持地理定位'));
      return;
    }
    var timeoutId = setTimeout(function () {
      reject(new Error('定位超时（10s），请检查定位权限'));
    }, 10000);

    navigator.geolocation.getCurrentPosition(
      function (position) {
        clearTimeout(timeoutId);
        var loc = _.cloneDeep(AddressModel);
        loc.longitude = position.coords.longitude;
        loc.latitude = position.coords.latitude;
        loc.address = '经纬度：' + loc.longitude.toFixed(6) + ', ' + loc.latitude.toFixed(6);
        resolve(loc);
      },
      function (error) {
        clearTimeout(timeoutId);
        var msg = '定位失败';
        if (error.code === 1) { msg = '定位权限被拒绝，请在浏览器设置中允许定位'; }
        else if (error.code === 2) { msg = '定位不可用，请检查 GPS/网络'; }
        else if (error.code === 3) { msg = '定位超时，请重试'; }
        reject(new Error(msg));
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 60000,
      }
    );
  });
}

// ── 统一 Provider 调度层 ────────────────────────────────────

export function getProvider() {
  var key = this.getApiKey();
  if (key) {
    return this.createGaodeProvider(key);
  }
  return this.createBrowserProvider();
}

// ── 核心方法：获取当前位置 ──────────────────────────────────

export function locateCurrent() {
  var self = this;
  if (_customState.locating) { return; }
  _customState.locating = true;
  _customState.locateError = '';
  self.forceUpdate();

  var provider = self.getProvider();

  if (provider.name === '高德地图') {
    // 先用浏览器 GPS 获取高精度坐标，再用高德逆地理编码
    self.browserGeolocate()
      .then(function (gpsLoc) {
        return self.gaodeReverseGeocode(provider, gpsLoc.longitude, gpsLoc.latitude);
      })
      .then(function (loc) {
        _customState.location = loc;
        _customState.locating = false;
        _customState.currentProvider = provider.name;
        _customState.locateError = '';
        self.forceUpdate();
        self.showToast('定位成功：' + (loc.addressPath || loc.address), 'success');
      })
      .catch(function (err) {
        // GPS 失败，降级到高德 IP 定位
        self.gaodeIPLocate(provider)
          .then(function (loc) {
            _customState.location = loc;
            _customState.locating = false;
            _customState.currentProvider = provider.name + '（IP定位）';
            _customState.locateError = '';
            self.forceUpdate();
            self.showToast('IP 定位成功（精度较低）', 'warning');
          })
          .catch(function (ipErr) {
            // 高德完全不可用，回退到浏览器定位
            self.browserGeolocate()
              .then(function (gpsLoc) {
                _customState.location = gpsLoc;
                _customState.locating = false;
                _customState.currentProvider = '浏览器定位';
                _customState.locateError = '';
                self.forceUpdate();
                self.showToast('已获取坐标，建议配置高德 Key 获取详细地址', 'warning');
              })
              .catch(function (finalErr) {
                _customState.locating = false;
                _customState.locateError = finalErr.message || '定位失败';
                self.forceUpdate();
                self.showToast(_customState.locateError, 'error');
              });
          });
      });
  } else {
    // 直接使用浏览器定位
    self.browserGeolocate()
      .then(function (gpsLoc) {
        _customState.location = gpsLoc;
        _customState.locating = false;
        _customState.currentProvider = '浏览器定位';
        _customState.locateError = '';
        self.forceUpdate();
        self.showToast('定位成功（需配置高德 Key 获取详细地址）', 'warning');
      })
      .catch(function (err) {
        _customState.locating = false;
        _customState.locateError = err.message || '定位失败';
        self.forceUpdate();
        self.showToast(_customState.locateError, 'error');
      });
  }
}

// ── 核心方法：搜索地址 ──────────────────────────────────────

export function searchAddress(keyword) {
  var self = this;
  if (!keyword || keyword.trim() === '') {
    _customState.searchResults = [];
    _customState.searchError = '';
    self.forceUpdate();
    return;
  }
  _customState.searchLoading = true;
  _customState.searchError = '';
  self.forceUpdate();

  var provider = self.getProvider();
  if (provider.name === '高德地图') {
    self.gaodeSearch(provider, keyword)
      .then(function (results) {
        _customState.searchLoading = false;
        _customState.searchResults = results;
        self.forceUpdate();
        if (results.length === 0) {
          self.showToast('未找到相关地址', 'warning');
        }
      })
      .catch(function (err) {
        _customState.searchLoading = false;
        _customState.searchError = err.message || '搜索失败';
        _customState.searchResults = [];
        self.forceUpdate();
        self.showToast('地址搜索失败，请检查网络或 API Key', 'error');
      });
  } else {
    _customState.searchLoading = false;
    _customState.searchError = '当前使用浏览器定位，不支持地址搜索，请配置高德地图 API Key';
    self.forceUpdate();
    self.showToast(_customState.searchError, 'warning');
  }
}

// ── 核心方法：选择搜索结果 ──────────────────────────────────

export function selectSearchResult(index) {
  var result = _customState.searchResults[index];
  if (!result) { return; }
  // 逆地理编码获取完整结构化地址
  var provider = this.getProvider();
  if (provider.name === '高德地图' && result.longitude && result.latitude) {
    this.gaodeReverseGeocode(provider, result.longitude, result.latitude)
      .then(function (loc) {
        _customState.location = loc;
        _customState.searchResults = [];
        _customState.searchKeyword = '';
        _customState.currentProvider = provider.name;
        this.forceUpdate();
        this.showToast('已选择：' + (loc.addressPath || loc.address), 'success');
      }.bind(this))
      .catch(function () {
        _customState.location = result;
        _customState.searchResults = [];
        _customState.searchKeyword = '';
        _customState.currentProvider = provider.name;
        this.forceUpdate();
        this.showToast('已选择：' + (result.addressPath || result.address), 'success');
      }.bind(this));
  } else {
    _customState.location = result;
    _customState.searchResults = [];
    _customState.searchKeyword = '';
    this.forceUpdate();
    this.showToast('已选择', 'success');
  }
}

// ── 核心方法：手动坐标输入 ──────────────────────────────────

export function manualLocate() {
  var self = this;
  var lng = parseFloat(_customState.manualLng);
  var lat = parseFloat(_customState.manualLat);
  if (isNaN(lng) || isNaN(lat)) {
    self.showToast('请输入有效的经纬度', 'error');
    return;
  }
  if (lng < -180 || lng > 180 || lat < -90 || lat > 90) {
    self.showToast('经纬度范围不合法', 'error');
    return;
  }

  var provider = self.getProvider();
  if (provider.name === '高德地图') {
    self.gaodeReverseGeocode(provider, lng, lat)
      .then(function (loc) {
        _customState.location = loc;
        _customState.manualMode = false;
        _customState.currentProvider = provider.name;
        self.forceUpdate();
        self.showToast('已定位：' + (loc.addressPath || loc.address), 'success');
      })
      .catch(function () {
        var loc = _.cloneDeep(AddressModel);
        loc.longitude = lng;
        loc.latitude = lat;
        loc.address = '经纬度：' + lng.toFixed(6) + ', ' + lat.toFixed(6);
        _customState.location = loc;
        _customState.manualMode = false;
        _customState.currentProvider = '手动输入';
        self.forceUpdate();
        self.showToast('已设置坐标（无法获取详细地址）', 'warning');
      });
  } else {
    var loc = _.cloneDeep(AddressModel);
    loc.longitude = lng;
    loc.latitude = lat;
    loc.address = '经纬度：' + lng.toFixed(6) + ', ' + lat.toFixed(6);
    _customState.location = loc;
    _customState.manualMode = false;
    _customState.currentProvider = '手动输入';
    self.forceUpdate();
    self.showToast('已设置坐标', 'success');
  }
}

// ── 地图选点：初始化高德地图 JS SDK ─────────────────────────

export function initMapPicker() {
  var self = this;
  var key = AMAP_JS_KEY || self.getApiKey();
  if (!key) {
    self.showToast('需要配置高德 JS SDK Key 才能使用地图选点', 'warning');
    return;
  }
  if (window.AMap) {
    _customState.mapVisible = true;
    self.forceUpdate();
    self.renderMap();
    return;
  }
  _customState.mapLoading = true;
  self.forceUpdate();

  var mapSDK = 'https://webapi.amap.com/maps?v=2.0&key=' + key + '&plugin=AMap.Geolocation';
  self.utils.loadScript(mapSDK)
    .then(function () {
      _customState.mapLoading = false;
      _customState.mapVisible = true;
      self.forceUpdate();
      var mapCb = function () { self.renderMap(); };
      setTimeout(mapCb, 200);
    })
    .catch(function (err) {
      _customState.mapLoading = false;
      self.forceUpdate();
      self.showToast('地图 SDK 加载失败：' + (err.message || '未知错误'), 'error');
    });
}

export function renderMap() {
  var self = this;
  var container = document.getElementById('map-container');
  if (!container || !window.AMap) { return; }

  var currentLoc = _customState.location;
  var centerLng = currentLoc.longitude || 116.397428;
  var centerLat = currentLoc.latitude || 39.90923;

  var mapObj = new window.AMap.Map('map-container', {
    zoom: 15,
    center: [centerLng, centerLat],
    resizeEnable: true,
  });

  var markerEl = new window.AMap.Marker({
    position: [centerLng, centerLat],
    draggable: true,
    title: '拖拽调整位置',
  });
  mapObj.add(markerEl);

  var updateAddress = function (lng, lat) {
    var provider = self.getProvider();
    if (provider.name === '高德地图') {
      self.gaodeReverseGeocode(provider, lng, lat)
        .then(function (loc) {
          _customState.mapPreviewLoc = loc;
          self.forceUpdate();
        })
        .catch(function () {});
    }
  };

  mapObj.on('click', function (e) {
    markerEl.setPosition([e.lnglat.getLng(), e.lnglat.getLat()]);
    updateAddress(e.lnglat.getLng(), e.lnglat.getLat());
  });

  markerEl.on('dragend', function (e) {
    updateAddress(e.target.getPosition().getLng(), e.target.getPosition().getLat());
  });

  updateAddress(centerLng, centerLat);
  _customState.mapObj = mapObj;
}

export function confirmMapPick() {
  var preview = _customState.mapPreviewLoc;
  if (preview && preview.longitude) {
    _customState.location = _.cloneDeep(preview);
    _customState.currentProvider = '高德地图（地图选点）';
  }
  this.closeMapPicker();
  this.showToast('地图选点已确认', 'success');
}

export function closeMapPicker() {
  _customState.mapVisible = false;
  _customState.mapPreviewLoc = null;
  _customState.mapObj = null;
  var container = document.getElementById('map-container');
  if (container) { container.innerHTML = ''; }
  this.forceUpdate();
}

// ── Tailwind 加载管理 ───────────────────────────────────────

export function ensureTailwind() {
  var self = this;
  if (window.__openyidaTailwindReady) { return Promise.resolve(); }
  if (window.__openyidaTailwindLoading) { return window.__openyidaTailwindLoading; }

  self.injectTailwindSource();
  window.__openyidaTailwindLoading = self.utils.loadScript(TAILWIND_CDN)
    .then(function () {
      window.__openyidaTailwindReady = true;
      self.forceUpdate();
    })
    .catch(function () {
      window.__openyidaTailwindFailed = true;
      self.forceUpdate();
    });
  return window.__openyidaTailwindLoading;
}

export function injectTailwindSource() {
  if (document.getElementById('openyida-tailwind-source')) { return; }
  var style = document.createElement('style');
  style.id = 'openyida-tailwind-source';
  style.type = 'text/tailwindcss';
  style.innerHTML = [
    '@import "tailwindcss/theme";',
    '@import "tailwindcss/preflight";',
    '@import "tailwindcss/utilities";',
  ].join('\n');
  document.head.appendChild(style);
}

// ── 生命周期 ────────────────────────────────────────────────

export function didMount() {
  var self = this;
  // 读取 URL 参数中的 API Key
  var urlParams = this.state && this.state.urlParams ? this.state.urlParams : {};
  if (urlParams.amapKey) {
    AMAP_WEB_KEY = urlParams.amapKey;
    AMAP_JS_KEY = urlParams.amapJsKey || '';
  }
  // 初始化
  self.ensureTailwind()
    .then(function () {
      _customState.initialized = true;
      self.forceUpdate();
      // 自动定位（如果首次加载）
      if (!_customState.location.longitude && !_customState.location.adcode) {
        setTimeout(function () { self.locateCurrent(); }, 500);
      }
    });
}

export function didUnmount() {
  // 清理地图实例
  if (_customState.mapObj) {
    _customState.mapObj.destroy();
    _customState.mapObj = null;
  }
}

// ── 输出给宜搭表单的标准化地址数据 ──────────────────────────

export function getOutputData() {
  var loc = _customState.location;
  var output = {};
  output.province = loc.province || '';
  output.city = loc.city || '';
  output.district = loc.district || '';
  output.street = loc.street || '';
  output.address = loc.address || '';
  output.longitude = loc.longitude || 0;
  output.latitude = loc.latitude || 0;
  output.adcode = loc.adcode || '';
  output.addressPath = loc.addressPath || '';
  // 宜搭标准格式
  output.fullText = [loc.province, loc.city, loc.district, loc.street, loc.address]
    .filter(function (v) { return !!v; }).join('');
  return output;
}

// ── 渲染：主界面 ────────────────────────────────────────────

export function renderJsx() {
  var self = this;
  var isMobile = self.utils.isMobile();
  var timestamp = this.state && this.state.timestamp;
  var loc = _customState.location;
  var hasLocation = !!(loc && (loc.longitude || loc.adcode || loc.address));

  // ── 样式定义 ─────────────────────────────────────────────
  var styles = {
    container: {
      maxWidth: isMobile ? '100%' : '520px',
      margin: '0 auto',
      padding: isMobile ? '12px' : '16px',
      borderRadius: '0 !important',
      minHeight: '100vh',
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
    },
    header: {
      fontSize: isMobile ? '16px' : '18px',
      fontWeight: '700',
      color: '#1F2937',
      marginBottom: '16px',
      display: 'flex',
      alignItems: 'center',
      gap: '8px',
    },
    searchRow: {
      display: 'flex',
      gap: '8px',
      marginBottom: '8px',
    },
    searchInput: {
      flex: 1,
      height: '38px',
      padding: '0 12px',
      border: '1px solid #D1D5DB',
      borderRadius: '8px',
      fontSize: '14px',
      outline: 'none',
      background: '#fff',
      boxSizing: 'border-box',
    },
    btn: {
      height: '38px',
      padding: '0 16px',
      border: '1px solid #D1D5DB',
      borderRadius: '8px',
      background: '#fff',
      color: '#374151',
      fontSize: '14px',
      fontWeight: '500',
      cursor: 'pointer',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      gap: '4px',
      whiteSpace: 'nowrap',
    },
    btnPrimary: {
      height: '38px',
      padding: '0 20px',
      border: 'none',
      borderRadius: '8px',
      background: '#2563EB',
      color: '#fff',
      fontSize: '14px',
      fontWeight: '600',
      cursor: 'pointer',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      gap: '6px',
      whiteSpace: 'nowrap',
    },
    locateBtn: {
      height: '44px',
      padding: '0 16px',
      border: '1px solid #BFDBFE',
      borderRadius: '10px',
      background: 'linear-gradient(135deg, #EFF6FF 0%, #DBEAFE 100%)',
      color: '#1E40AF',
      fontSize: '14px',
      fontWeight: '600',
      cursor: 'pointer',
      width: '100%',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      gap: '8px',
    },
    card: {
      background: '#fff',
      border: '1px solid #E5E7EB',
      borderRadius: '12px',
      padding: isMobile ? '12px' : '16px',
      marginBottom: '12px',
      boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
    },
    resultList: {
      border: '1px solid #E5E7EB',
      borderRadius: '10px',
      overflow: 'hidden',
      marginBottom: '8px',
      maxHeight: '320px',
      overflowY: 'auto',
    },
    resultItem: {
      padding: '12px 14px',
      borderBottom: '1px solid #F3F4F6',
      cursor: 'pointer',
      background: '#fff',
      transition: 'background 0.15s',
    },
    resultItemLast: {
      padding: '12px 14px',
      cursor: 'pointer',
      background: '#fff',
      transition: 'background 0.15s',
    },
    resultTitle: {
      fontSize: '14px',
      fontWeight: '500',
      color: '#1F2937',
      marginBottom: '2px',
    },
    resultSubtitle: {
      fontSize: '12px',
      color: '#9CA3AF',
    },
    fieldRow: {
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      padding: '6px 0',
      borderBottom: '1px solid #F9FAFB',
    },
    fieldLabel: {
      fontSize: '13px',
      color: '#6B7280',
      fontWeight: '500',
    },
    fieldValue: {
      fontSize: '13px',
      color: '#1F2937',
      textAlign: 'right',
      maxWidth: '60%',
      wordBreak: 'break-all',
    },
    mapContainer: {
      width: '100%',
      height: isMobile ? '280px' : '360px',
      borderRadius: '10px',
      overflow: 'hidden',
      border: '1px solid #E5E7EB',
      marginBottom: '12px',
    },
    manualRow: {
      display: 'flex',
      gap: '8px',
      alignItems: 'center',
      marginTop: '8px',
    },
    manualInput: {
      flex: 1,
      height: '34px',
      padding: '0 10px',
      border: '1px solid #D1D5DB',
      borderRadius: '6px',
      fontSize: '13px',
      outline: 'none',
      background: '#fff',
    },
    tag: {
      display: 'inline-block',
      padding: '2px 8px',
      borderRadius: '4px',
      fontSize: '11px',
      fontWeight: '500',
      background: '#DBEAFE',
      color: '#1E40AF',
      marginRight: '4px',
    },
    tagWarning: {
      display: 'inline-block',
      padding: '2px 8px',
      borderRadius: '4px',
      fontSize: '11px',
      fontWeight: '500',
      background: '#FEF3C7',
      color: '#92400E',
      marginRight: '4px',
    },
    errorBox: {
      padding: '12px',
      background: '#FEF2F2',
      border: '1px solid #FECACA',
      borderRadius: '8px',
      color: '#991B1B',
      fontSize: '13px',
      textAlign: 'center',
      marginBottom: '8px',
    },
    toast: {
      position: 'fixed',
      top: '20px',
      left: '50%',
      transform: 'translateX(-50%)',
      padding: '10px 20px',
      borderRadius: '10px',
      fontSize: '14px',
      fontWeight: '500',
      color: '#fff',
      zIndex: 9999,
      boxShadow: '0 8px 24px rgba(0,0,0,0.15)',
      maxWidth: '90%',
      textAlign: 'center',
    },
    link: {
      color: '#2563EB',
      cursor: 'pointer',
      fontSize: '13px',
      textDecoration: 'underline',
      background: 'none',
      border: 'none',
      padding: 0,
    },
  };

  // ── 渲染 ─────────────────────────────────────────────────
  return (
    <div style={styles.container}>
      <div style={{ display: 'none' }}>{timestamp}</div>

      {/* Toast 提示 */}
      {_customState.toastMessage ? (
        <div style={Object.assign({}, styles.toast, {
          background: _customState.toastType === 'error' ? '#EF4444'
            : _customState.toastType === 'warning' ? '#F59E0B'
            : '#10B981',
        })}>
          {_customState.toastMessage}
        </div>
      ) : null}

      {/* Header */}
      <div style={styles.header}>
        <span style={{fontSize:'20px'}}>📍</span> 智能定位
      </div>

      {/* 搜索栏 */}
      <div style={styles.searchRow}>
        <input
          id="search-input"
          defaultValue=""
          type="text"
          placeholder="搜索地址（如：天安门、万达广场）"
          style={styles.searchInput}
          onCompositionStart={function () { self._isComposing = true; }}
          onCompositionEnd={function (e) {
            self._isComposing = false;
            _customState.searchKeyword = e.target.value;
          }}
          onChange={function (e) {
            if (self._isComposing) { return; }
            _customState.searchKeyword = e.target.value;
          }}
          onKeyDown={function (e) {
            if (e.key === 'Enter') { self.searchAddress(_customState.searchKeyword); }
          }}
        />
        <button
          type="button"
          style={styles.btnPrimary}
          onClick={function () { self.searchAddress(_customState.searchKeyword); }}
        >
          🔍 搜索
        </button>
      </div>

      {/* 搜索结果列表 */}
      {_customState.searchLoading ? (
        <div style={Object.assign({}, styles.card, {textAlign:'center',color:'#6B7280'})}>
          搜索中...
        </div>
      ) : _customState.searchResults.length > 0 ? (
        <div style={styles.resultList}>
          {_customState.searchResults.map(function (item, idx) {
            var isLast = idx === _customState.searchResults.length - 1;
            return (
              <div
                key={idx}
                style={isLast ? styles.resultItemLast : styles.resultItem}
                onMouseEnter={function (e) { e.currentTarget.style.background = '#F9FAFB'; }}
                onMouseLeave={function (e) { e.currentTarget.style.background = '#fff'; }}
                onClick={function () { self.selectSearchResult(idx); }}
              >
                <div style={styles.resultTitle}>{item.address || item.name || '未知地址'}</div>
                <div style={styles.resultSubtitle}>
                  {item.addressPath || (item.longitude ? item.longitude.toFixed(6) + ', ' + item.latitude.toFixed(6) : '')}
                </div>
              </div>
            );
          })}
        </div>
      ) : _customState.searchError ? (
        <div style={styles.errorBox}>{_customState.searchError}</div>
      ) : null}

      {/* 操作按钮区 */}
      <div style={{ display: 'flex', gap: '8px', marginBottom: '12px', flexWrap: 'wrap' }}>
        <button
          type="button"
          disabled={_customState.locating}
          style={Object.assign({}, styles.locateBtn, {
            opacity: _customState.locating ? 0.6 : 1,
          })}
          onClick={function () { self.locateCurrent(); }}
        >
          {_customState.locating ? '🔄 定位中...' : '📍 获取当前位置'}
        </button>
      </div>

      <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
        <button
          type="button"
          style={Object.assign({}, styles.btn, { flex: 1 })}
          onClick={function () { self.initMapPicker(); }}
        >
          🗺️ 地图选点
        </button>
        <button
          type="button"
          style={Object.assign({}, styles.btn, { flex: 1 })}
          onClick={function () {
            _customState.manualMode = !_customState.manualMode;
            self.forceUpdate();
          }}
        >
          📐 {_customState.manualMode ? '收起' : '手动输入'}
        </button>
      </div>

      {/* 手动输入坐标 */}
      {_customState.manualMode ? (
        <div style={styles.card}>
          <div style={{ fontSize: '13px', fontWeight: '600', color: '#374151', marginBottom: '8px' }}>
            手动输入经纬度
          </div>
          <div style={styles.manualRow}>
            <input
              id="manual-lng"
              defaultValue=""
              type="number"
              step="any"
              placeholder="经度（-180~180）"
              style={styles.manualInput}
              onChange={function (e) { _customState.manualLng = e.target.value; }}
            />
            <input
              id="manual-lat"
              defaultValue=""
              type="number"
              step="any"
              placeholder="纬度（-90~90）"
              style={styles.manualInput}
              onChange={function (e) { _customState.manualLat = e.target.value; }}
            />
            <button
              type="button"
              style={Object.assign({}, styles.btnPrimary, { height: '34px', padding: '0 12px', fontSize: '13px' })}
              onClick={function () { self.manualLocate(); }}
            >
              定位
            </button>
          </div>
        </div>
      ) : null}

      {/* 地图选点容器 */}
      {_customState.mapVisible ? (
        <div>
          {_customState.mapLoading ? (
            <div style={Object.assign({}, styles.mapContainer, {
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#6B7280',
              background: '#F9FAFB',
              fontSize: '14px',
            })}>
              地图加载中...
            </div>
          ) : (
            <div>
              <div id="map-container" style={styles.mapContainer}></div>
              <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
                <button
                  type="button"
                  style={Object.assign({}, styles.btnPrimary, { flex: 1 })}
                  onClick={function () { self.confirmMapPick(); }}
                >
                  ✅ 确认此位置
                </button>
                <button
                  type="button"
                  style={Object.assign({}, styles.btn, { flex: 1 })}
                  onClick={function () { self.closeMapPicker(); }}
                >
                  取消
                </button>
              </div>
              {_customState.mapPreviewLoc ? (
                <div style={Object.assign({}, styles.card, {background:'#F0FDF4',border:'1px solid #BBF7D0',fontSize:'13px',color:'#166534'})}>
                  <div>预览：{_customState.mapPreviewLoc.addressPath || _customState.mapPreviewLoc.address || '拖拽标记调整位置'}</div>
                  <div style={{fontSize:'12px',color:'#6B7280',marginTop:'4px'}}>
                    坐标：{_customState.mapPreviewLoc.longitude.toFixed(6)}, {_customState.mapPreviewLoc.latitude.toFixed(6)}
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </div>
      ) : null}

      {/* 定位错误提示 */}
      {_customState.locateError ? (
        <div style={styles.errorBox}>{_customState.locateError}</div>
      ) : null}

      {/* 定位结果展示 */}
      {hasLocation ? (
        <div style={styles.card}>
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '12px',
          }}>
            <span style={{ fontSize: '15px', fontWeight: '700', color: '#1F2937' }}>
              📍 定位结果
            </span>
            <span style={styles.tag}>
              {_customState.currentProvider || '自动'}
            </span>
          </div>

          {/* 结构化地址 */}
          <div style={styles.fieldRow}>
            <span style={styles.fieldLabel}>省</span>
            <span style={styles.fieldValue}>{loc.province || '-'}</span>
          </div>
          <div style={styles.fieldRow}>
            <span style={styles.fieldLabel}>市</span>
            <span style={styles.fieldValue}>{loc.city || '-'}</span>
          </div>
          <div style={styles.fieldRow}>
            <span style={styles.fieldLabel}>区/县</span>
            <span style={styles.fieldValue}>{loc.district || '-'}</span>
          </div>
          <div style={styles.fieldRow}>
            <span style={styles.fieldLabel}>街道/镇</span>
            <span style={styles.fieldValue}>{loc.street || '-'}</span>
          </div>
          <div style={Object.assign({}, styles.fieldRow, { borderBottom: 'none' })}>
            <span style={styles.fieldLabel}>详细地址</span>
            <span style={styles.fieldValue}>{loc.address || '-'}</span>
          </div>

          {/* 经纬度与编码 */}
          <div style={{
            background: '#F9FAFB',
            borderRadius: '8px',
            padding: '10px 12px',
            marginTop: '10px',
            display: 'flex',
            flexWrap: 'wrap',
            gap: '8px',
          }}>
            <span style={styles.tag}>经度：{loc.longitude ? loc.longitude.toFixed(6) : '-'}</span>
            <span style={styles.tag}>纬度：{loc.latitude ? loc.latitude.toFixed(6) : '-'}</span>
            {loc.adcode ? <span style={styles.tag}>编码：{loc.adcode}</span> : null}
          </div>
        </div>
      ) : (
        <div style={Object.assign({}, styles.card, {
          textAlign: 'center',
          padding: '32px 16px',
          color: '#9CA3AF',
          fontSize: '14px',
        })}>
          <div style={{ fontSize: '32px', marginBottom: '8px' }}>📍</div>
          <div>点击"获取当前位置"开始定位</div>
          <div style={{ fontSize: '12px', marginTop: '4px' }}>
            或搜索地址 / 地图选点 / 手动输入经纬度
          </div>
        </div>
      )}

      {/* 底部提示 */}
      <div style={{
        textAlign: 'center',
        padding: '16px 0',
        fontSize: '12px',
        color: '#D1D5DB',
        borderTop: '1px solid #F3F4F6',
        marginTop: '8px',
      }}>
        支持高德地图 · 浏览器原生定位 · 手动输入
      </div>
    </div>
  );
}
