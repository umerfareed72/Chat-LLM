# Project Documentation

## Cloning the Repository

To get started, clone the repository to your local machine:

```bash
git https://github.com/umerfareed72/Chat-LLM.git
cd chat-llm
```

---

## Client Setup

The client is built using React Native. Follow these steps to set up the client:

1. Navigate to the client directory:
    ```bash
    cd client && cd ChatLLM
    ```

2. Install dependencies:
    ```bash
    npm install
    ```

3. Install CocoaPods (for iOS):
    ```bash
    cd ios
    pod install
    cd ..
    ```

4. Clean Gradle cache (for Android):
    ```bash
    cd android
    ./gradlew clean
    cd ..
    ```

5. Run the app on your emulator or device:
    - For iOS:
      ```bash
      npx react-native run-ios
      ```
    - For Android:
      ```bash
      npx react-native run-android
      ```

---

## Server Setup

The server is built using Node.js. Follow these steps to set up the server:

1. Navigate to the server directory:
    ```bash
    cd server
    ```

2. Install dependencies:
    ```bash
    npm install
    ```

3. Create a `.env` file in the server directory and configure the required environment variables.

4. Start the server:
    ```bash
    npm run dev
    ```

5. The server will run on `http://localhost:3000` by default.

---

## Notes

- Ensure you have Node.js and npm installed on your system.
- For the client, you may need to install additional tools like Xcode (for iOS) or Android Studio (for Android).
- Refer to the respective `README.md` files in the `client` and `server` directories for more detailed instructions.

