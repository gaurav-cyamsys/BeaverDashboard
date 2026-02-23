import axios from 'axios';

const API_BASE_URL =
  typeof import.meta !== 'undefined' && import.meta.env?.VITE_MONITORING_API
    ? import.meta.env.VITE_MONITORING_API
    : typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL
      ? import.meta.env.VITE_API_BASE_URL
      : 'http://localhost:3001';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

const getAuthHeaders = () => {
  const token = typeof window !== 'undefined' ? localStorage.getItem('jwt_token') : null;
  return token ? { Authorization: `Bearer ${token}` } : {};
};

export const authAPI = {
  login: async (credentials) => {
    const response = await api.post('/auth/login', credentials);
    return response;
  }
};

export const monitoringAPI = {
  fetchDevices: async () => {
    const response = await api.get('/devices', {
      headers: getAuthHeaders(),
    });
    return response;
  },

  fetchDeviceStructure: async (deviceId) => {
    const response = await api.get(`/devices/${deviceId}/structure`, {
      headers: getAuthHeaders(),
    });
    return response;
  },

  fetchGroupReadings: async (deviceId, groupId, params = {}) => {
    const response = await api.get(`/devices/${deviceId}/groups/${groupId}/readings`, {
      params,
      headers: getAuthHeaders(),
    });
    return response;
  },

  fetchSensorReadings: async (sensorId, params = {}) => {
    const response = await api.get(`/sensors/${sensorId}/readings`, {
      params,
      headers: getAuthHeaders(),
    });
    return response;
  },
};

export default api;
