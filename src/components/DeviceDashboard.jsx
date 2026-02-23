import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  BarChart3,
  Database,
  RefreshCw,
  Search,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { monitoringAPI } from '../services/api';

const timeRanges = [
  { label: '24h', value: '24h' },
  { label: '7d', value: '7d' },
  { label: '30d', value: '30d' },
  { label: 'Custom', value: 'custom' },
];

const GAUGE_LABELS = ['Load Cell-1', 'Load Cell-2', 'Load Cell-3'];
const CHART_COLORS = ['#2563eb', '#f97316', '#16a34a', '#9333ea', '#0ea5e9'];

const formatNumber = (value, suffix = '') => {
  if (value === null || value === undefined) return '—';
  const num = Number(value);
  if (!Number.isFinite(num)) return '—';
  return `${num.toFixed(2)}${suffix}`;
};

const getDeviceId = (device) => device?.deviceId || device?.device_id || device?.id;
const getSensorId = (sensor) => sensor?.sensorId || sensor?.sensor_id || sensor?.id;
const getInitialReading = (sensor) =>
  sensor?.initialReading ??
  sensor?.initial_reading ??
  sensor?.initialValue ??
  sensor?.initial_value ??
  null;
const getInitialTemperature = (sensor) =>
  sensor?.initial_temperature ??
  sensor?.initialTemperature ??
  sensor?.initial_temp ??
  sensor?.initialTemp ??
  null;
const getGaugeFactor = (sensor) =>
  sensor?.gauge_factor ??
  sensor?.gaugeFactor ??
  sensor?.gaugeFactorValue ??
  null;
const getRangeWindow = (range) => {
  const now = new Date();
  const endTime = now.toISOString();
  const startTime = new Date(now);

  switch (range) {
    case '7d':
      startTime.setDate(startTime.getDate() - 7);
      break;
    case '30d':
      startTime.setDate(startTime.getDate() - 30);
      break;
    default:
      startTime.setHours(startTime.getHours() - 24);
  }

  return {
    startTime: startTime.toISOString(),
    endTime,
  };
};

const parseTimestampValue = (value) => {
  if (value === null || value === undefined) {
    return null;
  }

  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }

  if (value instanceof Date) {
    const millis = value.getTime();
    return Number.isNaN(millis) ? null : millis;
  }

  if (typeof value !== 'string') {
    return null;
  }

  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }

  const direct = Date.parse(trimmed);
  if (!Number.isNaN(direct)) {
    return direct;
  }

  const dmyMatch = trimmed.match(
    /^(\d{2})[./-](\d{2})[./-](\d{4})(?:\s+(\d{2}):(\d{2})(?::(\d{2}))?)?$/
  );
  if (dmyMatch) {
    const [, day, month, year, hour = '00', minute = '00', second = '00'] = dmyMatch;
    const isoCandidate = `${year}-${month}-${day}T${hour}:${minute}:${second}Z`;
    const isoParsed = Date.parse(isoCandidate);
    if (!Number.isNaN(isoParsed)) {
      return isoParsed;
    }
  }

  return null;
};

const resolveRowTimestampValue = (row) => {
  if (!row) return null;
  const candidates = [
    row.timestamp,
    row.dateLabel,
    row.created_at,
    row.createdAt,
  ];

  for (const candidate of candidates) {
    const parsed = parseTimestampValue(candidate);
    if (parsed !== null) {
      return parsed;
    }
  }
  return null;
};

const formatTimestamp = (timestamp) => {
  if (!timestamp) return '—';
  const parsedValue = parseTimestampValue(timestamp);
  if (parsedValue === null) {
    return timestamp;
  }
  return new Date(parsedValue).toLocaleString();
};

const deriveReadingValue = (reading = {}) => {
  if (!reading) return null;
  const candidate =
    reading.value ??
    reading.reading_digit ??
    reading.readingDigit ??
    reading.final_load ??
    reading.finalLoad ??
    null;
  if (candidate === null || candidate === undefined) {
    return null;
  }
  const numeric = Number(candidate);
  return Number.isFinite(numeric) ? numeric : null;
};

const resolveSensorMetricLabels = (sensorType = '') => {
  const type = (sensorType || '').toLowerCase();
  if (type.includes('strain')) {
    return {
      value: 'Strain',
      relative: 'Relative Strain',
      cumulative: 'Cumulative Strain',
    };
  }
  if (type.includes('stress')) {
    return {
      value: 'Stress',
      relative: 'Relative Stress',
      cumulative: 'Cumulative Stress',
    };
  }
  if (type.includes('load')) {
    return {
      value: 'Load',
      relative: 'Relative Load',
      cumulative: 'Cumulative Load',
    };
  }
  return {
    value: 'Value',
    relative: 'Relative Value',
    cumulative: 'Cumulative Value',
  };
};

const escapeCSVValue = (value) => {
  if (value === null || value === undefined) {
    return '';
  }
  const stringValue = String(value).replace(/\r?\n/g, ' ');
  if (/[",]/.test(stringValue)) {
    return `"${stringValue.replace(/"/g, '""')}"`;
  }
  return stringValue;
};

const downloadCSV = (filename, headers, rows) => {
  const csvContent = [headers, ...rows]
    .map((row) => row.map(escapeCSVValue).join(','))
    .join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 0);
};

const buildRangeParams = (range, customRange = {}) => {
  if (range === 'custom') {
    const toIso = (value) => {
      if (!value) return null;
      const parsed = new Date(value);
      if (Number.isNaN(parsed.getTime())) {
        return null;
      }
      return parsed.toISOString();
    };

    const startIso = toIso(customRange.start);
    const endIso = toIso(customRange.end);

    if (!startIso || !endIso) {
      return null;
    }

    if (new Date(startIso).getTime() > new Date(endIso).getTime()) {
      return null;
    }

    return { startTime: startIso, endTime: endIso };
  }

  return getRangeWindow(range);
};

const DeviceDashboard = () => {
  const [devices, setDevices] = useState([]);
  const [filteredDevices, setFilteredDevices] = useState([]);
  const [selectedDevice, setSelectedDevice] = useState(null);
  const [selectedSensor, setSelectedSensor] = useState(null);
  const [sensorReadings, setSensorReadings] = useState([]);
  const [groups, setGroups] = useState([]);
  const [groupRows, setGroupRows] = useState([]);
  const [ungroupedSensors, setUngroupedSensors] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [sensorRange, setSensorRange] = useState('24h');
  const [groupRange, setGroupRange] = useState('24h');
  const [sensorCustomRange, setSensorCustomRange] = useState({ start: '', end: '' });
  const [groupCustomRange, setGroupCustomRange] = useState({ start: '', end: '' });
  const [isLoadingDevices, setIsLoadingDevices] = useState(true);
  const [isLoadingReadings, setIsLoadingReadings] = useState(false);
  const [isLoadingGroups, setIsLoadingGroups] = useState(false);
  const [isLoadingGroupRows, setIsLoadingGroupRows] = useState(false);
  const [error, setError] = useState(null);
  const [selectedGroup, setSelectedGroup] = useState(null);
  const [groupSearchTerm, setGroupSearchTerm] = useState('');
  const [sensorSearchTerm, setSensorSearchTerm] = useState('');

  const fetchDevices = async () => {
    try {
      setIsLoadingDevices(true);
      setError(null);
      const response = await monitoringAPI.fetchDevices();
      const deviceItems = (response.data?.devices || response.data?.data || []).map((device) => ({
        ...device,
        deviceId: getDeviceId(device),
      }));
      setDevices(deviceItems);
      setFilteredDevices(deviceItems);
    } catch (err) {
      console.error('Failed to fetch devices', err);
      setError('Unable to load devices. Please retry.');
      toast.error('Failed to fetch devices');
    } finally {
      setIsLoadingDevices(false);
    }
  };

  const fetchSensorReadings = async (
    sensorId,
    range = sensorRange,
    customRange = sensorCustomRange
  ) => {
    try {
      setIsLoadingReadings(true);
      setError(null);
      const rangeParams = buildRangeParams(range, customRange);
      if (!rangeParams) {
        toast.error('Please select a valid time range.');
        return;
      }
      const { startTime, endTime } = rangeParams;
      const response = await monitoringAPI.fetchSensorReadings(sensorId, {
        startTime,
        endTime,
        order: 'desc',
      });
      const readingItems = response.data?.readings || response.data?.data || [];
      setSensorReadings(readingItems);
    } catch (err) {
      console.error('Failed to fetch sensor readings', err);
      setError('Unable to load readings for this sensor.');
      toast.error('Failed to fetch readings');
    } finally {
      setIsLoadingReadings(false);
    }
  };

  const normalizeGroupList = (groupItems = []) =>
    groupItems.map((group, index) => {
      const id =
        group?.group ||
        group?.name ||
        group?.id ||
        group?.groupName ||
        `group-${index + 1}`;
      const label = group?.label || group?.displayName || group?.name || group?.group || `Group ${index + 1}`;
      const sensors =
        group?.sensors?.map((sensor) => ({
          sensorId: getSensorId(sensor) || sensor,
          sensorName: sensor?.sensorName || sensor?.name || sensor?.label,
          sensorType: sensor?.sensorType,
          unit: sensor?.unit,
          location: sensor?.location || sensor?.metadata?.location || null,
          initialReading: getInitialReading(sensor),
          initialTemperature: getInitialTemperature(sensor),
          gaugeFactor: getGaugeFactor(sensor),
        })) ||
        group?.sensorIds ||
        [];

      return { id, label, sensors };
    });

  const normalizeUngroupedSensors = (sensorItems = []) =>
    sensorItems.map((sensor) => ({
      ...sensor,
      sensorId: getSensorId(sensor),
      location: sensor?.location || sensor?.metadata?.location || null,
      initialReading: getInitialReading(sensor),
      initialTemperature: getInitialTemperature(sensor),
      gaugeFactor: getGaugeFactor(sensor),
    }));

  const fetchDeviceStructure = async (deviceId) => {
    if (!deviceId) return;
    try {
      setIsLoadingGroups(true);
      const response = await monitoringAPI.fetchDeviceStructure(deviceId);
      const structure = response.data?.structure || response.data || {};
      const normalizedGroups = normalizeGroupList(structure.groups);
      const normalizedUngrouped = normalizeUngroupedSensors(structure.ungroupedSensors);
      setGroups(normalizedGroups);
      setUngroupedSensors(normalizedUngrouped);
    } catch (err) {
      console.error('Failed to fetch device structure', err);
      toast.error('Failed to fetch device structure');
      setGroups([]);
      setUngroupedSensors([]);
    } finally {
      setIsLoadingGroups(false);
    }
  };

  const fetchGroupReadings = async (
    deviceId,
    groupId,
    range = groupRange,
    customRange = groupCustomRange
  ) => {
    if (!deviceId || !groupId) return;
    try {
      setIsLoadingGroupRows(true);
      setError(null);
      const rangeParams = buildRangeParams(range, customRange);
      if (!rangeParams) {
        toast.error('Please select a valid time range.');
        return;
      }
      const { startTime, endTime } = rangeParams;
      const response = await monitoringAPI.fetchGroupReadings(deviceId, groupId, {
        startTime,
        endTime,
      });
      const payload = response.data || {};
      let rows =
        payload.rows ||
        payload.readings ||
        payload.data ||
        [];
      if ((!rows || !rows.length) && Array.isArray(payload.sensors)) {
        rows = buildRowsFromSensorPayload(payload);
      }
      setGroupRows(rows);
    } catch (err) {
      console.error('Failed to fetch group readings', err);
      setGroupRows([]);
      setError('Unable to load gauge group readings. Please try again.');
      toast.error('Failed to fetch group readings');
    } finally {
      setIsLoadingGroupRows(false);
    }
  };

  useEffect(() => {
    fetchDevices();
  }, []);

  useEffect(() => {
    const filtered = devices.filter((device) => {
      const name = device.deviceName || device.deviceId || '';
      return name.toLowerCase().includes(searchTerm.toLowerCase());
    });
    setFilteredDevices(filtered);
  }, [devices, searchTerm]);

  const handleDeviceSelect = (device) => {
    const normalizedDevice = {
      ...device,
      deviceId: getDeviceId(device),
    };
    setSelectedDevice(normalizedDevice);
    setSelectedSensor(null);
    setSensorReadings([]);
    setGroups([]);
    setGroupRows([]);
    setUngroupedSensors([]);
    setSelectedGroup(null);
    setSensorRange('24h');
    setGroupRange('24h');
    setSensorCustomRange({ start: '', end: '' });
    setGroupCustomRange({ start: '', end: '' });
    setGroupSearchTerm('');
    setSensorSearchTerm('');
    fetchDeviceStructure(normalizedDevice.deviceId);
  };

  const handleGroupSelect = (groupId) => {
    setSelectedGroup(groupId);
    setGroupRange('24h');
    setGroupCustomRange({ start: '', end: '' });
    setSelectedSensor(null);
    setSensorReadings([]);
    setGroupRows([]);
  };

  const handleSensorSelect = (sensor) => {
    const normalizedSensor = {
      ...sensor,
      sensorId: getSensorId(sensor),
    };
    setSelectedSensor(normalizedSensor);
    setSelectedGroup(null);
    setGroupRows([]);
    setSensorRange('24h');
    setSensorCustomRange({ start: '', end: '' });
  };

  const handleCustomRangeChange = (target, field, value) => {
    if (target === 'sensor') {
      setSensorCustomRange((prev) => ({ ...prev, [field]: value }));
    } else {
      setGroupCustomRange((prev) => ({ ...prev, [field]: value }));
    }
  };

  useEffect(() => {
    if (!groups.length) {
      setSelectedGroup(null);
      setGroupRows([]);
      return;
    }

    if (selectedGroup && !groups.some((group) => group.id === selectedGroup)) {
      setSelectedGroup(null);
      setGroupRows([]);
    }
  }, [groups, selectedGroup]);

  useEffect(() => {
    if (!selectedDevice || !selectedGroup) return;
    if (groupRange === 'custom' && (!groupCustomRange.start || !groupCustomRange.end)) {
      return;
    }
    fetchGroupReadings(
      getDeviceId(selectedDevice),
      selectedGroup,
      groupRange,
      groupCustomRange
    );
  }, [selectedDevice, selectedGroup, groupRange, groupCustomRange]);

  useEffect(() => {
    if (!selectedSensor) return;
    if (sensorRange === 'custom' && (!sensorCustomRange.start || !sensorCustomRange.end)) {
      return;
    }
    fetchSensorReadings(selectedSensor.sensorId, sensorRange, sensorCustomRange);
  }, [selectedSensor, sensorRange, sensorCustomRange]);

  const gaugeLabels = GAUGE_LABELS;
  const sensorMetricLabels = useMemo(
    () => resolveSensorMetricLabels(selectedSensor?.sensorType),
    [selectedSensor]
  );


  const activeGroup = useMemo(() => {
    if (!selectedGroup) return null;
    return groups.find((group) => group.id === selectedGroup) || null;
  }, [groups, selectedGroup]);

  const groupSensorDetails = useMemo(() => {
    const sensors = activeGroup?.sensors || [];
    return GAUGE_LABELS.map((label, index) => {
      const sensor = sensors[index] || {};
      const sensorId = sensor.sensorId || null;
      return {
        label,
        sensorId,
        headerLabel: `LOAD CELL-${sensorId || index + 1}`,
        location: sensor.location || null,
        sensorType: sensor.sensorType || 'unknown',
        initialReading: sensor.initialReading ?? getInitialReading(sensor) ?? null,
        initialTemperature: sensor.initialTemperature ?? getInitialTemperature(sensor) ?? null,
        gaugeFactor: sensor.gaugeFactor ?? getGaugeFactor(sensor) ?? null,
      };
    });
  }, [activeGroup]);

  const filteredGroups = useMemo(() => {
    const term = groupSearchTerm.trim().toLowerCase();
    if (!term) {
      return groups;
    }
    return groups.filter((group) => {
      const base = `${group.label || ''} ${group.id || ''}`.toLowerCase();
      if (base.includes(term)) {
        return true;
      }
      if (Array.isArray(group.sensors)) {
        return group.sensors.some((sensor) => {
          if (sensor == null) return false;
          if (typeof sensor === 'string') {
            return sensor.toLowerCase().includes(term);
          }
          const sensorText = `${sensor.sensorName || ''} ${sensor.sensorId || ''} ${sensor.location || ''}`.toLowerCase();
          return sensorText.includes(term);
        });
      }
      return false;
    });
  }, [groups, groupSearchTerm]);

  const filteredUngroupedSensorsList = useMemo(() => {
    const term = sensorSearchTerm.trim().toLowerCase();
    if (!term) {
      return ungroupedSensors;
    }
    return ungroupedSensors.filter((sensor) => {
      const text = `${sensor.sensorName || ''} ${sensor.sensorId || ''} ${sensor.sensorType || ''} ${sensor.location || ''}`.toLowerCase();
      return text.includes(term);
    });
  }, [ungroupedSensors, sensorSearchTerm]);


  const resolveRowField = (row, keys) => {
    if (!row) return null;
    for (const key of keys) {
      if (row[key] !== undefined && row[key] !== null) {
        return row[key];
      }
    }
    return null;
  };

  const resolveMetricField = (row, keys) => {
    const direct = resolveRowField(row, keys);
    if (direct !== null) return direct;
    if (row?.metrics) {
      return resolveRowField(row.metrics, keys);
    }
    return null;
  };

  const getGaugeSlotData = (row, index) => {
    const slotKeyOptions = [
      `gauge${index + 1}`,
      `Gauge${index + 1}`,
      `gauge_${index + 1}`,
      `Gauge-${index + 1}`,
    ];

    const directValue = resolveRowField(row, slotKeyOptions);
    if (directValue && typeof directValue === 'object') {
      return directValue;
    }

    if (row?.gauges) {
      const objectValue =
        row.gauges[`gauge${index + 1}`] ??
        row.gauges[`Gauge${index + 1}`] ??
        row.gauges[`Gauge-${index + 1}`] ??
        row.gauges[`gauge_${index + 1}`];
      if (objectValue) {
        return objectValue;
      }
    }

    const arrayValue = Array.isArray(row?.gauges)
      ? row.gauges[index]
      : Array.isArray(row?.gaugeValues)
        ? row.gaugeValues[index]
        : null;

    if (arrayValue === null || arrayValue === undefined) {
      return { value: directValue ?? 0 };
    }

    if (typeof arrayValue === 'object') {
      return arrayValue;
    }

    return { value: arrayValue };
  };

  const getGaugeValuesFromRow = (row) => {
    return gaugeLabels.map((_, index) => {
      const slotData = getGaugeSlotData(row, index);
      const numeric = Number(slotData?.value);
      return Number.isFinite(numeric) ? numeric : 0;
    });
  };

  const getReadingDigitsFromRow = (row) => {
    return gaugeLabels.map((_, index) => {
      const slotData = getGaugeSlotData(row, index);
      const numeric = Number(
        slotData?.reading_digit ?? slotData?.readingDigit ?? slotData?.value ?? null
      );
      return Number.isFinite(numeric) ? numeric : null;
    });
  };

  const collectNumericValues = (maybeValues) => {
    if (!Array.isArray(maybeValues)) return [];
    return maybeValues
      .map((value) => {
        const num = Number(value);
        return Number.isFinite(num) ? num : null;
      })
      .filter((value) => value !== null);
  };

  const computeAverage = (values = []) => {
    if (!values.length) return null;
    const sum = values.reduce((acc, value) => acc + value, 0);
    return sum / values.length;
  };

  const buildRowsFromSensorPayload = (payload = {}) => {
    const sensorsList = Array.isArray(payload.sensors) ? payload.sensors : [];
    const gaugeSensors = [...sensorsList];

    while (gaugeSensors.length < 3) {
      gaugeSensors.push({
        sensorId: null,
        readings: [],
      });
    }

    const rowCount = gaugeSensors.reduce(
      (max, sensor) => Math.max(max, Array.isArray(sensor.readings) ? sensor.readings.length : 0),
      0
    );

    if (rowCount === 0) {
      return [];
    }

    const rows = [];
    let cumulativeLoad = 0;

    for (let rowIndex = 0; rowIndex < rowCount; rowIndex += 1) {
      const row = {
        gauges: {},
        temperatureSamples: [],
        readingDigitSamples: [],
        loadSamples: [],
        timestamps: [],
      };

      gaugeLabels.forEach((label, slotIndex) => {
        const sensor = gaugeSensors[slotIndex];
        const slotKey = `gauge${slotIndex + 1}`;
        const readingList = Array.isArray(sensor.readings) ? sensor.readings : [];
        const reading = readingList[rowIndex];
        const baseGauge = {
          label,
          sensorId: sensor.sensorId || null,
          value: 0,
          reading_digit: null,
          final_load: null,
          hasReading: false,
        };

        if (reading) {
          const gaugeValue = deriveReadingValue(reading);
          baseGauge.value = gaugeValue ?? 0;
          baseGauge.reading_digit = reading.reading_digit ?? reading.readingDigit ?? null;
          baseGauge.final_load = reading.final_load ?? reading.finalLoad ?? null;
          baseGauge.hasReading = true;

          if (typeof reading.temperature === 'number') {
            row.temperatureSamples.push(reading.temperature);
          }

          if (reading.timestamp) {
            row.timestamps.push(reading.timestamp);
          }

          const digit = Number(reading.reading_digit ?? reading.readingDigit);
          if (Number.isFinite(digit)) {
            row.readingDigitSamples.push(digit);
          }

          const loadSample = Number(reading.final_load ?? reading.finalLoad);
          if (Number.isFinite(loadSample)) {
            row.loadSamples.push(loadSample);
          }
        }

        row.gauges[slotKey] = baseGauge;
      });

      const gaugeValues = Object.values(row.gauges).map((gauge) => Number(gauge.value) || 0);
      const gaugeAverage = computeAverage(gaugeValues) ?? 0;
      const tempAverage = computeAverage(row.temperatureSamples);
      const digitAverage = computeAverage(row.readingDigitSamples);
      const loadValue = computeAverage(row.loadSamples);
      const loadTon = Number.isFinite(loadValue) ? loadValue : gaugeAverage;
      cumulativeLoad += loadTon;

      row.gaugeAverage = gaugeAverage;
      row.averageTemperature = tempAverage ?? null;
      row.averageReadingDigit = digitAverage ?? null;
      row.metrics = {
        loadTon,
        cumulativeLoadTon: cumulativeLoad,
      };
      row.timestamp = row.timestamps[0] || null;
      row.dateLabel = row.timestamp;

      delete row.temperatureSamples;
      delete row.readingDigitSamples;
      delete row.loadSamples;
      delete row.timestamps;

      rows.push(row);
    }

    return rows;
  };

  const computeSensorAverages = (sensor = {}) => {
    const readings = Array.isArray(sensor.readings) ? sensor.readings : [];
    const values = readings.map((reading) => Number(reading.value)).filter((value) => Number.isFinite(value));
    const temperatures = readings
      .map((reading) => Number(reading.temperature))
      .filter((value) => Number.isFinite(value));
    const readingDigits = readings
      .map((reading) => Number(reading.reading_digit ?? reading.readingDigit))
      .filter((value) => Number.isFinite(value));

    const avg = (arr) => (arr.length ? (arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(2) : '—');

    return {
      avgValue: avg(values),
      avgTemp: avg(temperatures),
      avgReadingDigit: avg(readingDigits),
    };
  };


  const sensorChartSeries = useMemo(() => {
    if (!selectedSensor) return [];
    const valuePoints = (sensorReadings || [])
      .map((reading) => {
        const timestamp = parseTimestampValue(reading.timestamp);
        const value = deriveReadingValue(reading);
        if (timestamp === null || value === null) {
          return null;
        }
        return { x: timestamp, y: value };
      })
      .filter(Boolean);

    const tempPoints = (sensorReadings || [])
      .map((reading) => {
        const timestamp = parseTimestampValue(reading.timestamp);
        const value = Number(reading.temperature);
        if (timestamp === null || !Number.isFinite(value)) {
          return null;
        }
        return { x: timestamp, y: value };
      })
      .filter(Boolean);

    const series = [];
    if (valuePoints.length) {
      series.push({
        id: `${selectedSensor.sensorId}-value`,
        label: `${selectedSensor.sensorName || selectedSensor.sensorId} (${selectedSensor.unit || 'value'})`,
        color: CHART_COLORS[0],
        points: valuePoints,
      });
    }
    if (tempPoints.length) {
      series.push({
        id: `${selectedSensor.sensorId}-temp`,
        label: 'Temperature (°C)',
        color: CHART_COLORS[1],
        points: tempPoints,
      });
    }
    return series;
  }, [selectedSensor, sensorReadings]);


  const getTemperatureValuesFromRow = (row) => {
    const values = [];
    collectNumericValues(row.temperatures).forEach((value) => values.push(value));
    collectNumericValues(row.temperatureValues).forEach((value) => values.push(value));
    collectNumericValues(row.sensorTemperatures).forEach((value) => values.push(value));

    for (let index = 1; index <= 3; index += 1) {
      const val =
        row[`temperature${index}`] ??
        row[`Temperature${index}`] ??
        row[`temp${index}`] ??
        row[`Temp${index}`];
      if (val !== undefined && val !== null) {
        const num = Number(val);
        if (Number.isFinite(num)) {
          values.push(num);
        }
      }
    }

    const fallback = resolveRowField(row, [
      'temperature',
      'Temperature',
      'avgTemperature',
      'averageTemperature',
      'temperature_avg',
      'temp',
    ]);
    if (fallback !== null) {
      const num = Number(fallback);
      if (Number.isFinite(num)) {
        values.push(num);
      }
    }

    return values;
  };

  const formatCsvNumber = (value) => {
    if (value === null || value === undefined) {
      return '';
    }
    const numeric = Number(value);
    return Number.isFinite(numeric) ? numeric.toFixed(2) : value;
  };

  const groupTableData = useMemo(() => {
    const sortedRows = [...groupRows].sort((a, b) => {
      const aTime = resolveRowTimestampValue(a);
      const bTime = resolveRowTimestampValue(b);
      if (aTime === null && bTime === null) return 0;
      if (aTime === null) return 1;
      if (bTime === null) return -1;
      return aTime - bTime;
    });

    let previousLoad = null;
    return sortedRows.map((row) => {
      const timestampValue = row.timestamp || row.dateLabel;
      const gaugeValues = getGaugeValuesFromRow(row);
      const gaugeAverage = row.gaugeAverage ?? computeAverage(gaugeValues);
      const avgTemperature = computeAverage(getTemperatureValuesFromRow(row));
      const readingDigits = getReadingDigitsFromRow(row).filter((value) =>
        Number.isFinite(value)
      );
      const readingDigitAverage = computeAverage(readingDigits);
      const loadTonValue = resolveMetricField(row, ['load_ton', 'loadTon', 'final_load', 'load']);
      const normalizedLoad =
        loadTonValue === null || loadTonValue === undefined
          ? 0
          : Number(loadTonValue);
      const loadTon = Number.isFinite(normalizedLoad) ? normalizedLoad : 0;
      const relativeLoad = previousLoad === null ? 0 : loadTon - previousLoad;
      const cumulativeLoad = Math.abs(loadTon);
      previousLoad = loadTon;

      return {
        row,
        timestamp: timestampValue,
        gaugeValues,
        gaugeAverage,
        avgTemperature,
        readingDigitAverage,
        loadTon,
        relativeLoad,
        cumulativeLoad,
      };
    });
  }, [groupRows]);

  const groupChartSeries = useMemo(() => {
    if (!selectedGroup || !groupTableData.length) return [];

    const points = groupTableData
      .map((entry) => {
        const timestamp = parseTimestampValue(entry.timestamp);
        if (timestamp === null) return null;

        const avg =
          entry.gaugeAverage ??
          (entry.gaugeValues ? computeAverage(entry.gaugeValues) : null);

        if (avg === null || avg === undefined || !Number.isFinite(Number(avg))) {
          return null;
        }

        return {
          x: timestamp,
          y: Number(avg),
        };
      })
      .filter(Boolean)
      .sort((a, b) => a.x - b.x);

    if (!points.length) return [];

    return [
      {
        id: 'group-average',
        label: `Average Load - ${selectedGroup}`,
        color: '#2563eb',
        points,
      },
    ];
  }, [groupTableData, selectedGroup]);

  const sensorTableData = useMemo(() => {
    if (!selectedSensor || !sensorReadings.length) {
      return [];
    }

    const sortedReadings = [...sensorReadings].sort((a, b) => {
      const aTime = parseTimestampValue(a?.timestamp || a?.created_at || a?.dateLabel);
      const bTime = parseTimestampValue(b?.timestamp || b?.created_at || b?.dateLabel);
      if (aTime === null && bTime === null) return 0;
      if (aTime === null) return 1;
      if (bTime === null) return -1;
      return aTime - bTime;
    });

    let previousValue = null;
    return sortedReadings.map((reading) => {
      const timestampValue =
        reading.timestamp ||
        reading.dateLabel ||
        reading.created_at ||
        reading.createdAt ||
        null;
      const derivedValue = deriveReadingValue(reading);
      const value = Number.isFinite(derivedValue) ? derivedValue : 0;
      const relativeValue = previousValue === null ? 0 : value - previousValue;
      const cumulativeValue = Math.abs(value);
      previousValue = value;

      return {
        timestamp: timestampValue,
        value,
        relativeValue,
        cumulativeValue,
        temperature: reading.temperature,
        readingDigit: reading.reading_digit ?? reading.readingDigit ?? null,
      };
    });
  }, [selectedSensor, sensorReadings]);

  const exportGroupTable = () => {
    if (!selectedGroup || !groupTableData.length) {
      toast.error('No group data available to export.');
      return;
    }

    const headers = [
      'Date',
      ...gaugeLabels,
      'Avg Value',
      'Avg Temperature (°C)',
      'Avg Reading Digit',
      'Load (Ton)',
      'Relative Load (Ton)',
      'Cumulative Load (Ton)',
    ];

    const csvRows = groupTableData.map((entry) => [
      formatTimestamp(entry.timestamp),
      ...entry.gaugeValues.map((value) => formatCsvNumber(value)),
      formatCsvNumber(entry.gaugeAverage),
      formatCsvNumber(entry.avgTemperature),
      formatCsvNumber(entry.readingDigitAverage),
      formatCsvNumber(entry.loadTon),
      formatCsvNumber(entry.relativeLoad),
      formatCsvNumber(entry.cumulativeLoad),
    ]);

    downloadCSV(
      `group-${selectedGroup}-readings.csv`,
      headers,
      csvRows
    );
  };

  const exportSensorTable = () => {
    if (!selectedSensor || !sensorTableData.length) {
      toast.error('No sensor readings available to export.');
      return;
    }

    const unitSuffix = selectedSensor.unit ? ` (${selectedSensor.unit})` : '';
    const headers = [
      'Timestamp',
      `${sensorMetricLabels.value}${unitSuffix}`,
      `${sensorMetricLabels.relative}${unitSuffix}`,
      `${sensorMetricLabels.cumulative}${unitSuffix}`,
      'Temperature (°C)',
      'Reading Digit',
    ];
    const csvRows = sensorTableData.map((entry) => [
      formatTimestamp(entry.timestamp),
      formatCsvNumber(entry.value),
      formatCsvNumber(entry.relativeValue),
      formatCsvNumber(entry.cumulativeValue),
      formatCsvNumber(entry.temperature),
      formatCsvNumber(entry.readingDigit),
    ]);

    downloadCSV(
      `sensor-${selectedSensor.sensorId}-readings.csv`,
      headers,
      csvRows
    );
  };

  const renderDeviceCard = () => {
    if (!selectedDevice) {
      return (
        <div className="bg-white rounded-lg shadow p-8 text-center text-gray-500">
          <p className="text-lg font-medium mb-2">Select a device to begin</p>
          <p>Use the list on the left to choose a device and load its structure.</p>
        </div>
      );
    }

    const summaryTiles = [
      {
        icon: BarChart3,
        label: 'Load Cell Groups',
        value: groups.length,
        accent: 'bg-blue-50 border-blue-100 text-blue-900',
        iconColor: 'text-blue-600',
      },
      {
        icon: Activity,
        label: 'Standalone Sensors',
        value: ungroupedSensors.length,
        accent: 'bg-emerald-50 border-emerald-100 text-emerald-900',
        iconColor: 'text-emerald-600',
      },
      {
        icon: Database,
        label: 'Device ID',
        value: selectedDevice.deviceId,
        accent: 'bg-purple-50 border-purple-100 text-purple-900',
        iconColor: 'text-purple-600',
      },
    ];

    const renderRangeButtons = (
      currentValue,
      onChange,
      customRange,
      onCustomChange
    ) => (
      <div>
        <div className="flex items-center gap-2">
          {timeRanges.map((range) => (
            <button
              key={range.value}
              onClick={() => onChange(range.value)}
              className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
                currentValue === range.value
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-white text-gray-600 border-gray-200 hover:border-blue-300'
              }`}
            >
              {range.label}
            </button>
          ))}
        </div>
        {currentValue === 'custom' && onCustomChange && (
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-gray-600">
            <label className="flex flex-col space-y-1">
              <span className="font-semibold text-gray-500">Start</span>
              <input
                type="datetime-local"
                value={customRange?.start || ''}
                onChange={(event) => onCustomChange('start', event.target.value)}
                className="w-full border border-gray-200 rounded-md px-2 py-1 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </label>
            <label className="flex flex-col space-y-1">
              <span className="font-semibold text-gray-500">End</span>
              <input
                type="datetime-local"
                value={customRange?.end || ''}
                onChange={(event) => onCustomChange('end', event.target.value)}
                className="w-full border border-gray-200 rounded-md px-2 py-1 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </label>
            <p className="sm:col-span-2 text-[11px] text-gray-500">
              Set both values to pull historical readings beyond the preset windows.
            </p>
          </div>
        )}
      </div>
    );

    const renderSelectionList = (
      title,
      description,
      items,
      selectedId,
      onSelect,
      loading,
      emptyText,
      filterValue = '',
      onFilterChange,
      filterPlaceholder = 'Search...'
    ) => (
      <div className="bg-white rounded-lg shadow border border-gray-200">
        <div className="border-b border-gray-200 px-6 py-4">
          <div className="flex items-center justify-between">
            <div>
              <h4 className="text-lg font-semibold text-gray-900">{title}</h4>
              <p className="text-sm text-gray-500">{description}</p>
            </div>
            {loading && <RefreshCw size={16} className="text-gray-400 animate-spin" />}
          </div>
        </div>
        {onFilterChange && (
          <div className="border-b border-gray-100 px-6 py-3 bg-gray-50">
            <input
              type="text"
              value={filterValue}
              onChange={(event) => onFilterChange(event.target.value)}
              placeholder={filterPlaceholder}
              className="w-full px-3 py-2 text-sm border border-gray-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        )}
        {items.length > 0 ? (
          <div className="max-h-80 overflow-y-auto divide-y divide-gray-100">
            {items.map((item) => {
              const isGroup = Array.isArray(item.sensors);
              const subtitle = isGroup
                ? item.sensors.length
                  ? item.sensors
                      .map((sensor) => sensor.sensorName || sensor.sensorId || sensor)
                      .filter(Boolean)
                      .join(', ')
                  : 'No sensors linked'
                : [item.sensorType || 'Sensor', item.unit]
                    .filter(Boolean)
                    .join(' · ');

              const locationLine = !isGroup
                ? `Location: ${item.location || '—'}`
                : null;
              const initialReadingLine = !isGroup
                ? `Initial Reading: ${formatNumber(item.initialReading)}`
                : null;
              const initialTemperatureLine = !isGroup
                ? `Initial Temp: ${formatNumber(item.initialTemperature, '°C')}`
                : null;
              const gaugeFactorLine = !isGroup
                ? `Gauge Factor: ${formatNumber(item.gaugeFactor)}`
                : null;

              return (
                <button
                  key={item.id || item.sensorId}
                  onClick={() => onSelect(item.id || item.sensorId)}
                  className={`w-full px-6 py-3 text-left transition-colors ${
                    selectedId === (item.id || item.sensorId)
                      ? 'bg-blue-50 border-l-4 border-blue-600'
                      : 'hover:bg-gray-50'
                  }`}
                >
                  <div className="font-medium text-gray-900">{item.label || item.sensorId}</div>
                  <div className="text-xs text-gray-500 mt-1">{subtitle || 'Sensor'}</div>
                 
                </button>
              );
            })}
          </div>
        ) : (
          <div className="px-6 py-8 text-sm text-gray-500">
            {filterValue?.trim() ? 'No matches found.' : emptyText}
          </div>
        )}
      </div>
    );

    return (
      <div className="space-y-6">
        

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {renderSelectionList(
            'Load Cell Groups',
            'Select a Load Cell group to view  readings.',
            filteredGroups,
            selectedGroup,
            handleGroupSelect,
            isLoadingGroups,
            isLoadingGroups ? 'Loading groups...' : 'No groups are configured for this device.',
            groupSearchTerm,
            setGroupSearchTerm,
            'Search groups or gauges...'
          )}
          {renderSelectionList(
            'Other Sensors',
            'Select a standalone sensor to view its readings and data',
            filteredUngroupedSensorsList.map((sensor) => ({
              ...sensor,
              id: sensor.sensorId,
              label: sensor.sensorName || sensor.sensorId,
            })),
            selectedSensor?.sensorId || null,
            (sensorId) => {
              const sensor = ungroupedSensors.find((item) => item.sensorId === sensorId);
              if (sensor) {
                handleSensorSelect(sensor);
              }
            },
            isLoadingGroups,
            isLoadingGroups ? 'Loading sensors...' : 'All sensors on this device are part of a gauge group.',
            sensorSearchTerm,
            setSensorSearchTerm,
            'Search sensors...'
          )}
        </div>

        {selectedGroup && (
          <div className="bg-white rounded-lg shadow border border-gray-200">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between border-b border-gray-200 px-6 py-4">
              <div>
                <h4 className="text-lg font-semibold text-gray-900">
                  Group {selectedGroup}
                </h4>
               
              </div>
              <div className="flex flex-col items-end gap-2">
                {renderRangeButtons(
                  groupRange,
                  setGroupRange,
                  groupCustomRange,
                  (field, value) => handleCustomRangeChange('group', field, value)
                )}
                {groupTableData.length > 0 && (
                  <button
                    onClick={exportGroupTable}
                    className="px-3 py-1.5 text-xs font-semibold text-blue-600 border border-blue-200 rounded hover:bg-blue-50"
                  >
                    Export CSV
                  </button>
                )}
              </div>
            </div>
            {activeGroup && (
              <div className="border-b border-gray-100 bg-gray-50 px-6 py-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {groupSensorDetails.map((info) => (
                    <div key={info.label} className="text-sm text-gray-600 space-y-1">
                      <div className="text-xs font-semibold uppercase text-gray-500 tracking-wide">
                        {info.headerLabel}
                      </div>
                      <div className="text-base font-semibold text-gray-900">
                        {info.sensorId || '—'}
                      </div>
                      <div className="text-xs text-gray-500">
                        {info.location ? `Location: ${info.location}` : 'Location not provided'}
                      </div>
                      <div className="text-xs text-gray-500">
                        Initial Reading: {formatNumber(info.initialReading)}
                      </div>
                      <div className="text-xs text-gray-500">
                        Initial Temp: {formatNumber(info.initialTemperature, '°C')}
                      </div>
                      <div className="text-xs text-gray-500">
                        Gauge Factor: {formatNumber(info.gaugeFactor)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {selectedGroup && groupChartSeries.length > 0 && (
              <div className="px-6 pt-6">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h5 className="text-sm font-semibold text-gray-800">Group Trend</h5>
                    <p className="text-xs text-gray-500">Load cell readings for the selected time range.</p>
                  </div>
                </div>
                <TimeSeriesChart series={groupChartSeries} height={260} />
              </div>
            )}

            {groupTableData.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">
                        Date
                      </th>
                      {groupSensorDetails.map((info, index) => (
                        <th
                          key={info.headerLabel || index}
                          className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider"
                        >
                          {info.headerLabel}
                        </th>
                      ))}
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">
                        Avg Value
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">
                         Temperature (°C)
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">
                         Reading Digit
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">
                        Load (Ton)
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">
                        Relative Load (Ton)
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">
                        Cumulative Load (Ton)
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {groupTableData.map((entry, index) => (
                      <tr key={entry.row?.id || entry.timestamp || index}>
                        <td className="px-4 py-3 text-sm text-gray-900">
                          {formatTimestamp(entry.timestamp)}
                        </td>
                        {groupSensorDetails.map((_, gaugeIndex) => (
                          <td
                            key={`${entry.timestamp || index}-gauge-${gaugeIndex}`}
                            className="px-4 py-3 text-sm text-gray-900"
                          >
                            {formatNumber(entry.gaugeValues[gaugeIndex])}
                          </td>
                        ))}
                        <td className="px-4 py-3 text-sm text-gray-900">
                          {formatNumber(entry.gaugeAverage)}
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-900">
                          {formatNumber(entry.avgTemperature, '°C')}
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-900">
                          {formatNumber(entry.readingDigitAverage)}
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-900">
                          {formatNumber(entry.loadTon, ' t')}
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-900">
                          {formatNumber(entry.relativeLoad, ' t')}
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-900">
                          {formatNumber(entry.cumulativeLoad, ' t')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-6 text-sm text-gray-500">
                {isLoadingGroupRows
                  ? 'Loading group readings...'
                  : 'Select a group to load aggregated readings.'}
              </div>
            )}
          </div>
        )}


        {selectedSensor && (
          <div className="bg-white rounded-lg shadow border border-gray-200">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between border-b border-gray-200 px-6 py-4">
              <div>
                <h4 className="text-lg font-semibold text-gray-900">
                  Sensor {selectedSensor.sensorName || selectedSensor.sensorId}
                </h4>
                <p className="text-sm text-gray-500">
                  {selectedSensor.sensorType} · {selectedSensor.unit || 'no unit'}
                </p>
                {selectedSensor.location && (
                  <p className="text-sm text-gray-500">Location: {selectedSensor.location}</p>
                )}
                {selectedSensor.initialReading !== undefined && selectedSensor.initialReading !== null && (
                  <p className="text-sm text-gray-500">
                    Initial Reading: {formatNumber(selectedSensor.initialReading)}
                  </p>
                )}
                {selectedSensor.initialTemperature !== undefined &&
                  selectedSensor.initialTemperature !== null && (
                    <p className="text-sm text-gray-500">
                      Initial Temp: {formatNumber(selectedSensor.initialTemperature, '°C')}
                    </p>
                  )}
                {(
                  <p className="text-sm text-gray-500">
                    Gauge Factor: {formatNumber(selectedSensor.gaugeFactor)}
                  </p>
                )}
              </div>
            <div className="flex items-center gap-3 mt-3 md:mt-0">
              {renderRangeButtons(
                sensorRange,
                setSensorRange,
                sensorCustomRange,
                (field, value) => handleCustomRangeChange('sensor', field, value)
              )}
              {selectedSensor && sensorTableData.length > 0 && (
                <button
                  onClick={exportSensorTable}
                  className="px-3 py-1.5 text-xs font-semibold text-blue-600 border border-blue-200 rounded hover:bg-blue-50"
                >
                  Export CSV
                </button>
              )}
              {isLoadingReadings && <RefreshCw size={16} className="text-gray-400 animate-spin" />}
            </div>
          </div>

            <div className="overflow-x-auto">
              {sensorChartSeries.length > 0 && (
                <div className="px-6 py-6">
                  <div className="flex items-center justify-between mb-3">
                    <div>
                      <h5 className="text-sm font-semibold text-gray-800">Sensor Trend</h5>
                      <p className="text-xs text-gray-500">Values aligned to the selected range.</p>
                    </div>
                  </div>
                  <TimeSeriesChart series={sensorChartSeries} height={260} />
                </div>
              )}
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Timestamp
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      {sensorMetricLabels.value}
                      {selectedSensor.unit ? ` (${selectedSensor.unit})` : ''}
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      {sensorMetricLabels.relative}
                      {selectedSensor.unit ? ` (${selectedSensor.unit})` : ''}
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      {sensorMetricLabels.cumulative}
                      {selectedSensor.unit ? ` (${selectedSensor.unit})` : ''}
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Temperature (°C)
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Reading Digit
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {sensorTableData.map((entry, index) => (
                    <tr key={entry.timestamp || index}>
                      <td className="px-6 py-4 text-sm text-gray-900">
                        {formatTimestamp(entry.timestamp)}
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-900">
                        {selectedSensor.unit
                          ? `${formatNumber(entry.value)} ${selectedSensor.unit}`
                          : formatNumber(entry.value)}
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-900">
                        {selectedSensor.unit
                          ? `${formatNumber(entry.relativeValue)} ${selectedSensor.unit}`
                          : formatNumber(entry.relativeValue)}
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-900">
                        {selectedSensor.unit
                          ? `${formatNumber(entry.cumulativeValue)} ${selectedSensor.unit}`
                          : formatNumber(entry.cumulativeValue)}
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-900">
                        {formatNumber(entry.temperature, '°C')}
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-900">
                        {entry.readingDigit ?? '—'}
                      </td>
                    </tr>
                  ))}
                  {!sensorTableData.length && (
                    <tr>
                      <td colSpan={6} className="text-center text-sm text-gray-500 py-8">
                        {isLoadingReadings ? 'Fetching sensor readings...' : 'Select a sensor to load data.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    );
  };

  if (isLoadingDevices) {
    return (
      <div className="flex items-center justify-center h-64">
        <RefreshCw className="animate-spin text-gray-400" size={32} />
        <span className="ml-2 text-gray-600">Loading devices...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-md p-4 flex items-center space-x-2">
          <AlertCircle className="text-red-500" size={20} />
          <span className="text-red-700">{error}</span>
          <button
            onClick={fetchDevices}
            className="ml-auto px-3 py-1 bg-red-600 text-white rounded text-sm hover:bg-red-700"
          >
            Retry
          </button>
        </div>
      )}

      <div className="flex flex-col lg:flex-row gap-6">
        <div className="w-full lg:w-80 flex-shrink-0 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold text-gray-800">Devices</h3>
            <button
              onClick={fetchDevices}
              className="p-2 rounded-full border border-gray-200 hover:bg-gray-100"
              title="Refresh devices"
            >
              <RefreshCw size={16} className={isLoadingDevices ? 'animate-spin' : ''} />
            </button>
          </div>
          <div className="relative">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Search devices..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-gray-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div className="bg-white rounded-lg shadow border border-gray-200 max-h-[28rem] overflow-y-auto">
            {filteredDevices.length === 0 ? (
              <div className="p-4 text-center text-gray-500">No devices found</div>
            ) : (
              <div className="divide-y divide-gray-100">
                {filteredDevices.map((device) => (
                  <button
                    key={device.deviceId}
                    onClick={() => handleDeviceSelect(device)}
                    className={`w-full text-left px-4 py-3 hover:bg-gray-50 transition-colors ${
                      selectedDevice?.deviceId === device.deviceId ? 'bg-blue-50 border-l-4 border-blue-500' : ''
                    }`}
                  >
                    <div className="font-medium text-gray-900">
                       {device.deviceId}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex-1">{renderDeviceCard()}</div>
      </div>
    </div>
  );
};

const TimeSeriesChart = ({ series, height = 260 }) => {
  const normalizedSeries = (series || [])
    .map((set) => ({
      ...set,
      points: Array.isArray(set.points)
        ? [...set.points].sort((a, b) => a.x - b.x)
        : [],
    }))
    .filter((set) => set.points.length);

  if (!normalizedSeries.length) {
    return (
      <div className="px-4 py-6 text-sm text-gray-500">Not enough data to render the chart.</div>
    );
  }

  const allPoints = normalizedSeries.flatMap((set) => set.points);
  const xs = allPoints.map((point) => point.x);
  const ys = allPoints.map((point) => point.y);
  const width = 700;
  const padding = { top: 20, right: 24, bottom: 36, left: 52 };
  const innerWidth = width - padding.left - padding.right;
  const innerHeight = height - padding.top - padding.bottom;
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  let minY = Math.min(...ys);
  let maxY = Math.max(...ys);
  if (minY === maxY) {
    minY -= 1;
    maxY += 1;
  }

  const scaleX = (value) => {
    if (maxX === minX) {
      return padding.left + innerWidth / 2;
    }
    return padding.left + ((value - minX) / (maxX - minX)) * innerWidth;
  };

  const scaleY = (value) => {
    if (maxY === minY) {
      return padding.top + innerHeight / 2;
    }
    return padding.top + ((maxY - value) / (maxY - minY)) * innerHeight;
  };

  const xTicks = 4;
  const yTicks = 4;
  const xTickValues = Array.from({ length: xTicks + 1 }, (_, index) =>
    minX + ((maxX - minX) * index) / xTicks
  );
  const yTickValues = Array.from({ length: yTicks + 1 }, (_, index) =>
    minY + ((maxY - minY) * index) / yTicks
  );

  return (
    <div className="bg-white rounded-lg border border-gray-200">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full"
        role="img"
        aria-label="Time series chart"
      >
        <line
          x1={padding.left}
          y1={height - padding.bottom}
          x2={width - padding.right}
          y2={height - padding.bottom}
          stroke="#d1d5db"
          strokeWidth="1"
        />
        <line
          x1={padding.left}
          y1={padding.top}
          x2={padding.left}
          y2={height - padding.bottom}
          stroke="#d1d5db"
          strokeWidth="1"
        />

        {yTickValues.map((value) => (
          <g key={`y-${value}`}>
            <line
              x1={padding.left - 6}
              y1={scaleY(value)}
              x2={padding.left}
              y2={scaleY(value)}
              stroke="#9ca3af"
              strokeWidth="1"
            />
            <text
              x={padding.left - 8}
              y={scaleY(value)}
              textAnchor="end"
              dominantBaseline="middle"
              fontSize="10"
              fill="#6b7280"
            >
              {value.toFixed(1)}
            </text>
          </g>
        ))}

        {xTickValues.map((value) => (
          <g key={`x-${value}`}>
            <line
              x1={scaleX(value)}
              y1={height - padding.bottom}
              x2={scaleX(value)}
              y2={height - padding.bottom + 6}
              stroke="#9ca3af"
              strokeWidth="1"
            />
            <text
              x={scaleX(value)}
              y={height - padding.bottom + 18}
              textAnchor="middle"
              fontSize="10"
              fill="#6b7280"
            >
              {formatChartAxisLabel(value)}
            </text>
          </g>
        ))}

        {normalizedSeries.map((set) => {
          const pathData = set.points
            .map((point, index) => `${index === 0 ? 'M' : 'L'} ${scaleX(point.x)} ${scaleY(point.y)}`)
            .join(' ');
          return (
            <g key={set.id || set.label}>
              <path
                d={pathData}
                fill="none"
                stroke={set.color || '#2563eb'}
                strokeWidth="2"
              />
              {set.points.map((point, index) => (
                <circle
                  key={`${set.id || set.label}-${index}`}
                  cx={scaleX(point.x)}
                  cy={scaleY(point.y)}
                  r={2.5}
                  fill={set.color || '#2563eb'}
                />
              ))}
            </g>
          );
        })}
      </svg>

      <div className="flex flex-wrap items-center gap-4 px-4 py-3 text-xs text-gray-600 border-t border-gray-100">
        {normalizedSeries.map((set) => (
          <div key={`legend-${set.id || set.label}`} className="flex items-center gap-2">
            <span
              className="w-3 h-3 rounded-full"
              style={{ backgroundColor: set.color || '#2563eb' }}
            />
            <span>{set.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

const formatChartAxisLabel = (timestamp) => {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
};

export default DeviceDashboard;
