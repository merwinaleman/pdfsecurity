"""
PDF Security Server
Encrypts PDFs with password protection and permission restrictions using pikepdf
Serves the frontend and handles PDF encryption API
"""

from flask import Flask, request, send_file, jsonify, send_from_directory
from flask_cors import CORS
import pikepdf
from pikepdf import Pdf, Permissions, Encryption
import io
import os
import secrets

app = Flask(__name__, static_folder='.', static_url_path='')
CORS(app)  # Enable CORS for frontend access

# Serve frontend
@app.route('/')
def index():
    return send_from_directory('.', 'index.html')

@app.route('/<path:filename>')
def serve_static(filename):
    return send_from_directory('.', filename)

@app.route('/encrypt', methods=['POST'])
def encrypt_pdf():
    """
    Encrypt a PDF with password and permissions.
    
    Expected form data:
    - file: The PDF file
    - userPassword: Password required to open (optional)
    - disablePrinting: "true" or "false"
    - disableCopying: "true" or "false"
    """
    try:
        # Get the uploaded file
        if 'file' not in request.files:
            return jsonify({'error': 'No file provided'}), 400
        
        file = request.files['file']
        if file.filename == '':
            return jsonify({'error': 'No file selected'}), 400
        
        # Get options
        user_password = request.form.get('userPassword', '')
        disable_printing = request.form.get('disablePrinting', 'false') == 'true'
        disable_copying = request.form.get('disableCopying', 'false') == 'true'
        
        # Read the PDF
        pdf_bytes = file.read()
        
        # Open with pikepdf
        pdf = Pdf.open(io.BytesIO(pdf_bytes))
        
        # Set up permissions
        permissions = Permissions(
            # Printing
            print_lowres=not disable_printing,
            print_highres=not disable_printing,
            # Copying text
            extract=not disable_copying,
            # Other permissions (restrict by default for security)
            modify_annotation=True,
            modify_assembly=False,
            modify_form=True,
            modify_other=False,
            accessibility=not disable_copying  # Screen readers need this
        )
        
        # Generate a strong owner password (hidden from user)
        owner_password = secrets.token_urlsafe(32)
        
        # Set encryption
        # Use user_password only if provided, otherwise no password to open
        encryption = Encryption(
            owner=owner_password,
            user=user_password if user_password else '',
            allow=permissions
        )
        
        # Save to bytes
        output = io.BytesIO()
        pdf.save(output, encryption=encryption)
        output.seek(0)
        
        # Return the encrypted PDF
        return send_file(
            output,
            mimetype='application/pdf',
            as_attachment=True,
            download_name=f"{os.path.splitext(file.filename)[0]}_secured.pdf"
        )
        
    except Exception as e:
        print(f"Error encrypting PDF: {e}")
        return jsonify({'error': str(e)}), 500

@app.route('/health', methods=['GET'])
def health():
    """Health check endpoint"""
    return jsonify({'status': 'ok'})

if __name__ == '__main__':
    port = int(os.environ.get('PORT', 5000))
    print("PDF Security Server starting...")
    print(f"Running on http://127.0.0.1:{port}")
    app.run(host='0.0.0.0', port=port, debug=True)
