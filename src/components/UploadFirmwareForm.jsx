import React, { useState } from 'react';
import { Upload, Loader } from 'lucide-react';
import toast from 'react-hot-toast';
import { firmwareAPI } from '../services/api';

const UploadFirmwareForm = ({ onClose, onSuccess, isReplace = false, existingVersion = '' }) => {
  const [version, setVersion] = useState(existingVersion);
  const [file, setFile] = useState(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleFileChange = (e) => {
    setFile(e.target.files[0] || null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!version.trim()) {
      toast.error('Version is required');
      return;
    }
    
    if (!file) {
      toast.error('Please select a file');
      return;
    }

    setIsLoading(true);
    
    try {
      const formData = new FormData();
      formData.append('version', version);
      
      formData.append('file', file);

      if (isReplace) {
        await firmwareAPI.replace(formData);
      } else {
        await firmwareAPI.upload(formData);
      }

      toast.success(`Firmware ${isReplace ? 'replaced' : 'uploaded'} successfully`);
      onSuccess();
      onClose();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Operation failed');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">
          Version
        </label>
        <input
          type="text"
          value={version}
          onChange={(e) => setVersion(e.target.value)}
          className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
          placeholder="Enter version (e.g., 1.0.0)"
          required
        />
      </div>
      
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">
          Files
        </label>
        <input
          type="file"
          onChange={handleFileChange}
          className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
          required
        />
        {file && (
          <div className="mt-2">
            <p className="text-sm text-gray-600">Selected file:</p>
            <p className="text-sm text-gray-500">• {file.name}</p>
          </div>
        )}
      </div>
      
      <div className="flex space-x-3 justify-end pt-4">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 text-gray-600 border border-gray-300 rounded-md hover:bg-gray-50 transition-colors"
          disabled={isLoading}
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={isLoading}
          className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors flex items-center space-x-2"
        >
          {isLoading ? (
            <>
              <Loader size={16} className="animate-spin" />
              <span>Processing...</span>
            </>
          ) : (
            <>
              <Upload size={16} />
              <span>{isReplace ? 'Replace' : 'Upload'}</span>
            </>
          )}
        </button>
      </div>
    </form>
  );
};

export default UploadFirmwareForm;