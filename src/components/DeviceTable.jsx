import React, { useState, useEffect } from 'react';
import { RefreshCw, Settings, Trash2, CheckSquare, Square, Search, ChevronLeft, ChevronRight, ArrowUpDown, ArrowUp, ArrowDown, EarOffIcon } from 'lucide-react';
import toast from 'react-hot-toast';
import { deviceAPI, firmwareAPI } from '../services/api';
import { ConfirmModal } from './Modals';

const DeviceTable = () => {
  const [devices, setDevices] = useState([]);
  const [filteredDevices, setFilteredDevices] = useState([]);
  const [firmwareVersions, setFirmwareVersions] = useState([]);
  const [selectedDevices, setSelectedDevices] = useState(new Set());
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage] = useState(10);
  const [sortField, setSortField] = useState('DEVICE_ID');
  const [sortDirection, setSortDirection] = useState('asc');
  const [isLoading, setIsLoading] = useState(true);
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showBulkUpdateModal, setShowBulkUpdateModal] = useState(false);
  const [selectedDevice, setSelectedDevice] = useState(null);
  const [updateVersion, setUpdateVersion] = useState('');
  const [isBulkUpdating, setIsBulkUpdating] = useState(false);

  const fetchDevices = async () => {
    try {
      setIsLoading(true);
      const response = await deviceAPI.list();
      setDevices(response.data.data || []);
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to fetch devices');
    } finally {
      setIsLoading(false);
    }
  };

  const fetchFirmwareVersions = async () => {
    try {
      const response = await firmwareAPI.list();
      
      const versions = response.data.data?.map(fw => fw.filename) || [];
      setFirmwareVersions(versions);
      if (versions.length > 0) {
        setUpdateVersion(versions[0]);
      }
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to fetch firmware versions');
    }
  };

  useEffect(() => {
    fetchDevices();
    fetchFirmwareVersions();
  }, []);

  useEffect(() => {
    let filtered = devices.filter(device =>
      device.DEVICE_ID.toLowerCase().includes(searchTerm.toLowerCase()) ||
      device.SITE_ID.toLowerCase().includes(searchTerm.toLowerCase()) ||
      device.FIRMWARE_VERSION.toLowerCase().includes(searchTerm.toLowerCase()) ||
      device.FILENAME.toLowerCase().includes(searchTerm.toLowerCase())
    );

    // Sort filtered results
    filtered.sort((a, b) => {
      const aValue = a[sortField];
      const bValue = b[sortField];
      
      if (sortDirection === 'asc') {
        return aValue.localeCompare(bValue);
      } else {
        return bValue.localeCompare(aValue);
      }
    });

    setFilteredDevices(filtered);
    setCurrentPage(1);
    setSelectedDevices(new Set()); // Clear selections when filtering
  }, [devices, searchTerm, sortField, sortDirection]);

  const handleSort = (field) => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  const getSortIcon = (field) => {
    if (sortField !== field) {
      return <ArrowUpDown size={14} className="text-gray-400" />;
    }
    return sortDirection === 'asc' ? 
      <ArrowUp size={14} className="text-blue-600" /> : 
      <ArrowDown size={14} className="text-blue-600" />;
  };

  // Pagination
  const totalPages = Math.ceil(filteredDevices.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const currentDevices = filteredDevices.slice(startIndex, endIndex);

  const goToPage = (page) => {
    setCurrentPage(Math.max(1, Math.min(page, totalPages)));
  };

  const handleDeviceSelect = (FILENAME) => {
    const newSelected = new Set(selectedDevices);
    if (newSelected.has(FILENAME)) {
      newSelected.delete(FILENAME);
    } else {
      newSelected.add(FILENAME);
    }
    setSelectedDevices(newSelected);
  };

  const handleSelectAll = () => {
    if (selectedDevices.size === currentDevices.length && currentDevices.length > 0) {
      setSelectedDevices(new Set());
    } else {
      setSelectedDevices(new Set(currentDevices.map(d => d.FILENAME)));
    }
  };

  const handleUpdateDevice = async () => {
    try {
      await deviceAPI.update({
        FILENAME: selectedDevice.FILENAME,
        FIRMWARE_VERSION: updateVersion
      });
      toast.success('Device updated successfully');
      fetchDevices();
      setShowUpdateModal(false);
      setSelectedDevice(null);
    } catch (error) {
      console.error('Update failed:', error);
    }
  };

  const handleDeleteDevice = async () => {
    try {
      await deviceAPI.delete({ FILENAME: selectedDevice.FILENAME });
      toast.success('Device configuration deleted successfully');
      fetchDevices();
      setShowDeleteModal(false);
      setSelectedDevice(null);
    } catch (error) {
      toast.error(error.response?.data?.message || 'Delete failed');
    }
  };

  const handleBulkUpdate = async () => {
    try {
      if (selectedDevices.size === 0) {
        toast.error('Please select at least one device');
        return;
      }

      setIsBulkUpdating(true);

      if (selectedDevices.size === filteredDevices.length) {
        // Update all devices
        const response = await deviceAPI.updateAll({
          FIRMWARE_VERSION: updateVersion
        });
        toast.success(response.data.message || 'Devices updated successfully');
      } else {
        // Update selected devices
        const response = await deviceAPI.updateSelected({
          FILENAME: Array.from(selectedDevices),
          FIRMWARE_VERSION: updateVersion
        });
        toast.success(response.data.message || 'Devices updated successfully');
      }
      fetchDevices();
      setShowBulkUpdateModal(false);
      setSelectedDevices(new Set());
    } catch (error) {
      toast.error(error.response?.data?.message || 'Bulk update failed');
    }
     finally {
      setIsBulkUpdating(false);
    }
  };

  const handleUpdateClick = (device) => {
    setSelectedDevice(device);
    setShowUpdateModal(true);
  };

  const handleDeleteClick = (device) => {
    setSelectedDevice(device);
    setShowDeleteModal(true);
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <RefreshCw className="animate-spin text-gray-400" size={32} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-bold text-gray-800">Device Management</h2>
        <div className="flex space-x-3">
          {selectedDevices.size > 0 && (
            <button
              onClick={() => setShowBulkUpdateModal(true)}
              className="flex items-center space-x-2 px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 transition-colors"
            >
              <Settings size={16} />
              <span>Update Selected ({selectedDevices.size})</span>
            </button>
          )}
          <button
            onClick={fetchDevices}
            className="flex items-center space-x-2 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors"
          >
            <RefreshCw size={16} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Search Bar */}
      <div className="flex items-center space-x-4">
        <div className="relative flex-1 max-w-md">
          <Search size={20} className="absolute left-3 top-3 text-gray-400" />
          <input
            type="text"
            placeholder="Search devices..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div className="text-sm text-gray-600">
          Showing {currentDevices.length} of {filteredDevices.length} results
        </div>
      </div>

      <div className="bg-white rounded-lg shadow overflow-hidden">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left">
                <button
                  onClick={handleSelectAll}
                  className="text-gray-400 hover:text-gray-600"
                >
                  {selectedDevices.size === currentDevices.length && currentDevices.length > 0 ? (
                    <CheckSquare size={16} />
                  ) : (
                    <Square size={16} />
                  )}
                </button>
              </th>
              <th 
                className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                onClick={() => handleSort('DEVICE_ID')}
              >
                <div className="flex items-center space-x-1">
                  <span>Device ID</span>
                  {getSortIcon('DEVICE_ID')}
                </div>
              </th>
              <th 
                className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                onClick={() => handleSort('SITE_ID')}
              >
                <div className="flex items-center space-x-1">
                  <span>Site ID</span>
                  {getSortIcon('SITE_ID')}
                </div>
              </th>
              <th 
                className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                onClick={() => handleSort('FIRMWARE_VERSION')}
              >
                <div className="flex items-center space-x-1">
                  <span>Firmware Version</span>
                  {getSortIcon('FIRMWARE_VERSION')}
                </div>
              </th>
              <th 
                className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                onClick={() => handleSort('FILENAME')}
              >
                <div className="flex items-center space-x-1">
                  <span>Filename</span>
                  {getSortIcon('FILENAME')}
                </div>
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {currentDevices.length === 0 ? (
              <tr>
                <td colSpan="6" className="px-6 py-8 text-center text-gray-500">
                  {searchTerm ? 'No devices match your search.' : 'No devices found.'}
                </td>
              </tr>
            ) : (
              currentDevices.map((device, index) => (
                <tr key={index} className="hover:bg-gray-50">
                  <td className="px-6 py-4 whitespace-nowrap">
                    <button
                      onClick={() => handleDeviceSelect(device.FILENAME)}
                      className="text-gray-400 hover:text-gray-600"
                    >
                      {selectedDevices.has(device.FILENAME) ? (
                        <CheckSquare size={16} className="text-blue-600" />
                      ) : (
                        <Square size={16} />
                      )}
                    </button>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                    {device.DEVICE_ID}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                    {device.SITE_ID}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                    {device.FIRMWARE_VERSION}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                    {device.FILENAME}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium space-x-2">
                    <button
                      onClick={() => handleUpdateClick(device)}
                      className="text-blue-600 hover:text-blue-800 transition-colors"
                    >
                      Update
                    </button>
                    <button
                      onClick={() => handleDeleteClick(device)}
                      className="text-red-600 hover:text-red-800 transition-colors"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="bg-white px-4 py-3 flex items-center justify-between border-t border-gray-200">
            <div className="flex-1 flex justify-between sm:hidden">
              <button
                onClick={() => goToPage(currentPage - 1)}
                disabled={currentPage === 1}
                className="relative inline-flex items-center px-4 py-2 border border-gray-300 text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Previous
              </button>
              <button
                onClick={() => goToPage(currentPage + 1)}
                disabled={currentPage === totalPages}
                className="ml-3 relative inline-flex items-center px-4 py-2 border border-gray-300 text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Next
              </button>
            </div>
            <div className="hidden sm:flex-1 sm:flex sm:items-center sm:justify-between">
              <div>
                <p className="text-sm text-gray-700">
                  Showing <span className="font-medium">{startIndex + 1}</span> to{' '}
                  <span className="font-medium">{Math.min(endIndex, filteredDevices.length)}</span> of{' '}
                  <span className="font-medium">{filteredDevices.length}</span> results
                </p>
              </div>
              <div>
                <nav className="relative z-0 inline-flex rounded-md shadow-sm -space-x-px">
                  <button
                    onClick={() => goToPage(currentPage - 1)}
                    disabled={currentPage === 1}
                    className="relative inline-flex items-center px-2 py-2 rounded-l-md border border-gray-300 bg-white text-sm font-medium text-gray-500 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <ChevronLeft size={16} />
                  </button>
                  {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
                    <button
                      key={page}
                      onClick={() => goToPage(page)}
                      className={`relative inline-flex items-center px-4 py-2 border text-sm font-medium ${
                        page === currentPage
                          ? 'z-10 bg-blue-50 border-blue-500 text-blue-600'
                          : 'bg-white border-gray-300 text-gray-500 hover:bg-gray-50'
                      }`}
                    >
                      {page}
                    </button>
                  ))}
                  <button
                    onClick={() => goToPage(currentPage + 1)}
                    disabled={currentPage === totalPages}
                    className="relative inline-flex items-center px-2 py-2 rounded-r-md border border-gray-300 bg-white text-sm font-medium text-gray-500 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <ChevronRight size={16} />
                  </button>
                </nav>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Update Device Modal */}
      <ConfirmModal
        isOpen={showUpdateModal}
        onClose={() => setShowUpdateModal(false)}
        onConfirm={handleUpdateDevice}
        title="Update Device Firmware"
        message={
          <div className="space-y-4">
            <p>Update firmware for device {selectedDevice?.DEVICE_ID}?</p>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Select Firmware Version:
              </label>
              <select
                value={updateVersion}
                onChange={(e) => setUpdateVersion(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {firmwareVersions.map(version => (
                  <option key={version} value={version}>{version}</option>
                ))}
              </select>
            </div>
          </div>
        }
      />

      {/* Delete Device Modal */}
      <ConfirmModal
        isOpen={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        onConfirm={handleDeleteDevice}
        title="Delete Device Configuration"
        message={`Are you sure you want to delete the configuration for device "${selectedDevice?.DEVICE_ID}"? This action cannot be undone.`}
        isDestructive={true}
      />

      {/* Bulk Update Modal */}
      <ConfirmModal
        isOpen={showBulkUpdateModal}
        onClose={() => setShowBulkUpdateModal(false)}
        onConfirm={handleBulkUpdate}
        title="Bulk Update Devices"
        isLoading={isBulkUpdating}
        message={
          <div className="space-y-4">
            <p>Update firmware for {selectedDevices.size} selected device(s)?</p>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Select Firmware Version:
              </label>
              <select
                value={updateVersion}
                onChange={(e) => setUpdateVersion(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {firmwareVersions.map(version => (
                  <option key={version} value={version}>{version}</option>
                ))}
              </select>
            </div>
          </div>
        }
      />
    </div>
  );
};

export default DeviceTable;