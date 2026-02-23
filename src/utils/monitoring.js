const toNumber = (value) => {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : null;
};

const average = (values) => {
  if (!values.length) return null;
  const sum = values.reduce((acc, value) => acc + value, 0);
  return sum / values.length;
};

export const extractLatestReading = (sensor) => {
  if (!sensor) return null;
  if (sensor.latestReading) return sensor.latestReading;
  if (sensor.recentReadings?.length) return sensor.recentReadings[0];
  if (sensor.readings?.length) return sensor.readings[0];
  return null;
};

export const buildSensorAverages = (sensor) => {
  if (!sensor) return { averageTemperature: null, averageReadingDigit: null };

  if (sensor.aggregates) {
    return {
      averageTemperature: sensor.aggregates.avgTemperature ?? null,
      averageReadingDigit: sensor.aggregates.avgReadingDigit ?? null,
    };
  }

  const samples = sensor.recentReadings || sensor.readings || [];
  const tempValues = [];
  const readingDigitValues = [];

  samples.forEach((sample) => {
    const temperature = toNumber(sample?.temperature);
    if (temperature !== null) {
      tempValues.push(temperature);
    }

    const digit = toNumber(sample?.reading_digit ?? sample?.readingDigit);
    if (digit !== null) {
      readingDigitValues.push(digit);
    }
  });

  return {
    averageTemperature: average(tempValues),
    averageReadingDigit: average(readingDigitValues),
  };
};

export const buildGroupAverages = (sensors = []) => {
  const groupMap = {};

  sensors.forEach((sensor) => {
    const group = sensor.group || 'Ungrouped';
    const { averageTemperature, averageReadingDigit } = buildSensorAverages(sensor);

    if (!groupMap[group]) {
      groupMap[group] = {
        group,
        sensorCount: 0,
        temperatureSum: 0,
        temperatureSamples: 0,
        readingDigitSum: 0,
        readingDigitSamples: 0,
      };
    }

    const groupEntry = groupMap[group];
    groupEntry.sensorCount += 1;

    if (averageTemperature !== null) {
      groupEntry.temperatureSum += averageTemperature;
      groupEntry.temperatureSamples += 1;
    }

    if (averageReadingDigit !== null) {
      groupEntry.readingDigitSum += averageReadingDigit;
      groupEntry.readingDigitSamples += 1;
    }
  });

  return Object.values(groupMap).map((entry) => ({
    group: entry.group,
    sensorCount: entry.sensorCount,
    avgTemperature:
      entry.temperatureSamples > 0 ? entry.temperatureSum / entry.temperatureSamples : null,
    avgReadingDigit:
      entry.readingDigitSamples > 0
        ? entry.readingDigitSum / entry.readingDigitSamples
        : null,
  }));
};
