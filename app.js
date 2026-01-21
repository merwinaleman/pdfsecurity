/**
 * PDF Security Application
 * Sends PDFs to server for encryption with password protection and permission restrictions
 */

// Configuration - uses same origin in production, localhost in dev
const API_URL = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
    ? 'http://127.0.0.1:5000'
    : '';  // Empty string = same origin

// DOM Elements
const dropzone = document.getElementById('dropzone');
const fileInput = document.getElementById('fileInput');
const fileInfo = document.getElementById('fileInfo');
const fileName = document.getElementById('fileName');
const fileSize = document.getElementById('fileSize');
const removeFile = document.getElementById('removeFile');
const enablePassword = document.getElementById('enablePassword');
const passwordGroup = document.getElementById('passwordGroup');
const password = document.getElementById('password');
const togglePassword = document.getElementById('togglePassword');
const eyeOpen = document.getElementById('eyeOpen');
const eyeClosed = document.getElementById('eyeClosed');
const disablePrinting = document.getElementById('disablePrinting');
const disableSelecting = document.getElementById('disableSelecting');
const processBtn = document.getElementById('processBtn');
const statusSection = document.getElementById('statusSection');
const loadingSpinner = document.getElementById('loadingSpinner');
const statusText = document.getElementById('statusText');
const successSection = document.getElementById('successSection');
const downloadBtn = document.getElementById('downloadBtn');

// State
let selectedFile = null;
let securedPdfBlob = null;
let securedFileName = null;

// Initialize
function init() {
    setupEventListeners();
    updateProcessButtonState();
    checkServerHealth();
}

// Check if server is running
async function checkServerHealth() {
    try {
        const response = await fetch(`${API_URL}/health`);
        if (response.ok) {
            console.log('Server is running');
        }
    } catch (error) {
        console.warn('Server not available:', error.message);
    }
}

// Event Listeners
function setupEventListeners() {
    // File Upload
    dropzone.addEventListener('click', () => fileInput.click());
    dropzone.addEventListener('dragover', handleDragOver);
    dropzone.addEventListener('dragleave', handleDragLeave);
    dropzone.addEventListener('drop', handleDrop);
    fileInput.addEventListener('change', handleFileSelect);
    removeFile.addEventListener('click', handleRemoveFile);

    // Password toggle
    enablePassword.addEventListener('change', handlePasswordToggle);
    togglePassword.addEventListener('click', handleTogglePasswordVisibility);

    // Options change
    disablePrinting.addEventListener('change', updateProcessButtonState);
    disableSelecting.addEventListener('change', updateProcessButtonState);
    password.addEventListener('input', updateProcessButtonState);

    // Process button
    processBtn.addEventListener('click', handleProcessPdf);

    // Download button
    downloadBtn.addEventListener('click', handleDownload);
}

// Drag and Drop Handlers
function handleDragOver(e) {
    e.preventDefault();
    e.stopPropagation();
    dropzone.classList.add('dragover');
}

function handleDragLeave(e) {
    e.preventDefault();
    e.stopPropagation();
    dropzone.classList.remove('dragover');
}

function handleDrop(e) {
    e.preventDefault();
    e.stopPropagation();
    dropzone.classList.remove('dragover');

    const files = e.dataTransfer.files;
    if (files.length > 0) {
        const file = files[0];
        if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
            setSelectedFile(file);
        } else {
            showError('Please select a PDF file');
        }
    }
}

function handleFileSelect(e) {
    const file = e.target.files[0];
    if (file) {
        setSelectedFile(file);
    }
}

function setSelectedFile(file) {
    selectedFile = file;
    fileName.textContent = file.name;
    fileSize.textContent = formatFileSize(file.size);
    fileInfo.classList.remove('hidden');
    dropzone.style.display = 'none';
    resetStatus();
    updateProcessButtonState();
}

function handleRemoveFile(e) {
    e.stopPropagation();
    selectedFile = null;
    securedPdfBlob = null;
    securedFileName = null;
    fileInput.value = '';
    fileInfo.classList.add('hidden');
    dropzone.style.display = 'block';
    resetStatus();
    updateProcessButtonState();
}

// Password Handlers
function handlePasswordToggle() {
    if (enablePassword.checked) {
        passwordGroup.classList.remove('hidden');
    } else {
        passwordGroup.classList.add('hidden');
        password.value = '';
    }
    updateProcessButtonState();
}

function handleTogglePasswordVisibility() {
    if (password.type === 'password') {
        password.type = 'text';
        eyeOpen.classList.add('hidden');
        eyeClosed.classList.remove('hidden');
    } else {
        password.type = 'password';
        eyeOpen.classList.remove('hidden');
        eyeClosed.classList.add('hidden');
    }
}

// Process PDF via Server
async function handleProcessPdf() {
    if (!selectedFile) return;

    // Validate password if enabled
    if (enablePassword.checked && !password.value.trim()) {
        showError('Please enter a password');
        password.focus();
        return;
    }

    showProcessing();

    try {
        statusText.textContent = 'Uploading PDF...';

        // Create form data
        const formData = new FormData();
        formData.append('file', selectedFile);
        formData.append('userPassword', enablePassword.checked ? password.value.trim() : '');
        formData.append('disablePrinting', disablePrinting.checked.toString());
        formData.append('disableCopying', disableSelecting.checked.toString());

        statusText.textContent = 'Encrypting PDF...';

        // Send to server
        const response = await fetch(`${API_URL}/encrypt`, {
            method: 'POST',
            body: formData
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.error || 'Server error');
        }

        // Get the encrypted PDF
        securedPdfBlob = await response.blob();

        // Get filename from Content-Disposition header or generate one
        const contentDisposition = response.headers.get('Content-Disposition');
        if (contentDisposition) {
            const match = contentDisposition.match(/filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/);
            if (match) {
                securedFileName = match[1].replace(/['"]/g, '');
            }
        }
        if (!securedFileName) {
            const originalName = selectedFile.name.replace(/\.pdf$/i, '');
            securedFileName = `${originalName}_secured.pdf`;
        }

        console.log('PDF encrypted successfully, size:', securedPdfBlob.size);
        showSuccess();
    } catch (error) {
        console.error('Error processing PDF:', error);
        if (error.message.includes('Failed to fetch')) {
            showError('Server not available. Please try again later.');
        } else {
            showError('Failed to process PDF: ' + error.message);
        }
    }
}

function handleDownload() {
    if (!securedPdfBlob) return;

    // Create download link
    const url = URL.createObjectURL(securedPdfBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = securedFileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}

// UI Helpers
function updateProcessButtonState() {
    const hasFile = selectedFile !== null;
    const hasAnyOption = disablePrinting.checked || disableSelecting.checked || enablePassword.checked;
    const passwordValid = !enablePassword.checked || password.value.trim().length > 0;

    processBtn.disabled = !(hasFile && hasAnyOption && passwordValid);
}

function showProcessing() {
    statusSection.classList.remove('hidden');
    loadingSpinner.classList.remove('hidden');
    statusText.classList.remove('hidden');
    successSection.classList.add('hidden');
    processBtn.disabled = true;
    statusText.textContent = 'Processing...';
}

function showSuccess() {
    loadingSpinner.classList.add('hidden');
    statusText.classList.add('hidden');
    successSection.classList.remove('hidden');
    processBtn.disabled = false;
}

function showError(message) {
    loadingSpinner.classList.add('hidden');
    statusText.textContent = message;
    statusText.style.color = '#ef4444';
    statusText.classList.remove('hidden');
    statusSection.classList.remove('hidden');
    processBtn.disabled = false;

    // Reset after 5 seconds
    setTimeout(() => {
        statusText.style.color = '';
        resetStatus();
        updateProcessButtonState();
    }, 5000);
}

function resetStatus() {
    statusSection.classList.add('hidden');
    loadingSpinner.classList.remove('hidden');
    statusText.classList.remove('hidden');
    successSection.classList.add('hidden');
    statusText.textContent = 'Processing...';
    statusText.style.color = '';
}

// Utility Functions
function formatFileSize(bytes) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

// Initialize on DOM ready
document.addEventListener('DOMContentLoaded', init);
