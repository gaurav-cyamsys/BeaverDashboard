import React, { useState, useEffect } from 'react';
import { Upload, Trash2, RefreshCw, Search, ChevronLeft, ChevronRight, ArrowUpDown, ArrowUp, ArrowDown } from 'lucide-react';
import toast from 'react-hot-toast';
import { firmwareAPI } from '../services/api';
import { ConfirmModal, FormModal } from './Modals';
import UploadFirmwareForm from './UploadFirmwareForm';

const FirmwareTable = () => {
  const [firmwares, setFirmwares] = useState([]);
  const [filteredFirmwares, setFilteredFirmwares] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage] = useState(10);
  const [sortField, setSortField] = useState('version');
  const [sortDirection, setSortDirection] = useState('asc');
  const [isLoading, setIsLoading] = useState(true);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [showReplaceModal, setShowReplaceModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [selectedFirmware, setSelectedFirmware] = useState(null);

  const fetchFirmwares = async () => {
  try {
    setIsLoading(true);
    const response = await firmwareAPI.list();
    setFirmwares(response.data.data || []);
  } catch (error) {
    console.error('Failed to fetch firmwares:', error);
    toast.error('Failed to fetch firmware list');
  } finally {
    setIsLoading(false);
  }
};

useEffect(() => {
  fetchFirmwares();
}, []);

  useEffect(() => {
    let filtered = firmwares.filter(firmware =>
      firmware.filename.toLowerCase().includes(searchTerm.toLowerCase()) ||
      firmware.version.toLowerCase().includes(searchTerm.toLowerCase()) ||
      firmware.path.toLowerCase().includes(searchTerm.toLowerCase())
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

    setFilteredFirmwares(filtered);
    setCurrentPage(1);
  }, [firmwares, searchTerm, sortField, sortDirection]);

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
  const totalPages = Math.ceil(filteredFirmwares.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const currentFirmwares = filteredFirmwares.slice(startIndex, endIndex);

  const goToPage = (page) => {
    setCurrentPage(Math.max(1, Math.min(page, totalPages)));
  };

  const handleDelete = async () => {
    try {
      await firmwareAPI.delete({ version: selectedFirmware.version });
      toast.success('Firmware deleted successfully');
      fetchFirmwares();
      setShowDeleteModal(false);
      setSelectedFirmware(null);
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to delete firmware');
    }
  };

  const handleReplace = (firmware) => {
    setSelectedFirmware(firmware);
    setShowReplaceModal(true);
  };

  const handleDeleteClick = (firmware) => {
    setSelectedFirmware(firmware);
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
        <h2 className="text-2xl font-bold text-gray-800">Firmware Management</h2>
        <button
          onClick={() => setShowUploadModal(true)}
          className="flex items-center space-x-2 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors"
        >
          <Upload size={16} />
          <span>Upload New Firmware</span>
        </button>
      </div>

      {/* Search Bar */}
      <div className="flex items-center space-x-4">
        <div className="relative flex-1 max-w-md">
          <Search size={20} className="absolute left-3 top-3 text-gray-400" />
          <input
            type="text"
            placeholder="Search firmware..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div className="text-sm text-gray-600">
          Showing {currentFirmwares.length} of {filteredFirmwares.length} results
        </div>
      </div>

      <div className="bg-white rounded-lg shadow overflow-hidden">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th 
                className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                onClick={() => handleSort('filename')}
              >
                <div className="flex items-center space-x-1">
                  <span>Filename</span>
                  {getSortIcon('filename')}
                </div>
              </th>
              <th 
                className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                onClick={() => handleSort('version')}
              >
                <div className="flex items-center space-x-1">
                  <span>Version</span>
                  {getSortIcon('version')}
                </div>
              </th>
              <th 
                className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                onClick={() => handleSort('path')}
              >
                <div className="flex items-center space-x-1">
                  <span>Path</span>
                  {getSortIcon('path')}
                </div>
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {currentFirmwares.length === 0 ? (
              <tr>
                <td colSpan="4" className="px-6 py-8 text-center text-gray-500">
                  {searchTerm ? 'No firmware files match your search.' : 'No firmware files found. Upload your first firmware to get started.'}
                </td>
              </tr>
            ) : (
              currentFirmwares.map((firmware, index) => (
                <tr key={index} className="hover:bg-gray-50">
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                    {firmware.filename}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                    {firmware.version}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                    {firmware.path}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium space-x-2">
                    <button
                      onClick={() => handleReplace(firmware)}
                      className="text-blue-600 hover:text-blue-800 transition-colors"
                    >
                      Replace
                    </button>
                    <button
                      onClick={() => handleDeleteClick(firmware)}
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
                  <span className="font-medium">{Math.min(endIndex, filteredFirmwares.length)}</span> of{' '}
                  <span className="font-medium">{filteredFirmwares.length}</span> results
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

      {/* Upload Modal */}
      <FormModal
        isOpen={showUploadModal}
        onClose={() => setShowUploadModal(false)}
        title="Upload New Firmware"
      >
        <UploadFirmwareForm
          onClose={() => setShowUploadModal(false)}
          onSuccess={fetchFirmwares}
        />
      </FormModal>

      {/* Replace Modal */}
      <FormModal
        isOpen={showReplaceModal}
        onClose={() => setShowReplaceModal(false)}
        title="Replace Firmware"
      >
        <UploadFirmwareForm
          onClose={() => setShowReplaceModal(false)}
          onSuccess={fetchFirmwares}
          isReplace={true}
          existingVersion={selectedFirmware?.version || ''}
        />
      </FormModal>

      {/* Delete Confirmation Modal */}
      <ConfirmModal
        isOpen={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        onConfirm={handleDelete}
        title="Delete Firmware"
        message={`Are you sure you want to delete firmware version "${selectedFirmware?.version}"? This action cannot be undone.`}
        isDestructive={true}
      />
    </div>
  );
};

export default FirmwareTable;