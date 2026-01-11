🌍 Bilingual Bridge: English ↔ Kannada
Bridging language barriers in real-time.

A high-performance, low-latency speech-to-speech translator. This application leverages the Gemini 2.5 Flash Multimodal Live API to facilitate natural, fluid conversations between English and Kannada speakers.

📸 Demo
(Place a screenshot of your UI or a GIF of the translation in action here)

✨ Key Features
🗣️ Real-Time Bi-Directional Translation

Seamlessly detects spoken language (English or Kannada).

Responds instantly with synthesized audio in the target language.

⚡ Low Latency Architecture

Powered by Gemini 2.5 Flash for near-instantaneous processing.

Uses WebSocket connections for continuous audio streaming.

📝 Live Transcription

Watch the conversation unfold with real-time text feedback.

🎨 Typographic Excellence

Integrated Tiro Kannada font to ensure complex Kannada scripts render beautifully and legibly.

💎 Modern UI/UX

Deep slate aesthetic with indigo accents, built with Tailwind CSS.

Fully responsive design for mobile and desktop.

🛠️ Tech Stack
AI Model: Google Gemini 2.5 Flash

API: Multimodal Live API (via WebSockets)

Frontend: HTML5, Tailwind CSS, JavaScript

Backend/Runtime: Node.js

Fonts: Google Fonts (Tiro Kannada)

🚀 Getting Started
Follow these steps to set up the project locally.

Prerequisites
Node.js (v18 or higher recommended)

A Google Cloud Project with the Gemini API enabled.

An API Key from Google AI Studio.

1. Clone the Repository
Bash

git clone https://github.com/your-username/bilingual-bridge.git
cd bilingual-bridge
2. Install Dependencies
Bash

npm install
3. Configure Environment Variables
Create a .env file in the root directory to keep your API key secure.

Mac/Linux:

Bash

cp .env.example .env
(Or manually create a file named .env)

Add your key to the file:

Code snippet

API_KEY=your_actual_api_key_here
4. Run the Application
Start the development server:

Bash

npm run dev
Open your browser and navigate to http://localhost:3000 (or the port shown in your terminal).

📖 Usage Guide
Grant Permissions: Allow microphone access when prompted by the browser.

Start/Stop: Click the Microphone icon to begin the session.

Speak Naturally: Speak a sentence in English; the AI will reply in Kannada (and vice versa).

Read: View the live transcriptions in the chat window.

🌐 Deployment (Vercel)
This project is optimized for deployment on Vercel.

Push your code to a GitHub repository.

Import the project into Vercel.

Crucial Step: In Vercel Project Settings > Environment Variables, add:

Key: API_KEY

Value: your_google_api_key

Deploy!

🔮 Future Roadmap
[ ] Add "Save Transcript" functionality.

[ ] Toggle for "Text-only" mode.

[ ] Support for local audio device selection.

[ ] Offline mode integration (PWA).

🤝 Contributing
Contributions are welcome!

Fork the project.

Create your feature branch (git checkout -b feature/AmazingFeature).

Commit your changes (git commit -m 'Add some AmazingFeature').

Push to the branch (git push origin feature/AmazingFeature).

Open a Pull Request.

⚠️ Troubleshooting
Git Upload Errors (curl 55 / RPC failed): This usually happens if you try to upload the node_modules folder.

Ensure you have a .gitignore file.

Add node_modules/ to it.

Run git rm -r --cached . and re-commit.

📜 License
Distributed under the MIT License. See LICENSE for more information.
