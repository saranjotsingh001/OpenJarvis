# Clipswise in OpenJarvis

Set the Clipswise HTTPS homepage before restarting the OpenJarvis server. In Windows Command Prompt, from the project folder:

```bat
set "CLIPSWISE_URL=https://your-clipswise-site.example"
start-jarvis.bat
```

In the full chat, expand **Clipswise** above the message box and sign in using your Clipswise account. The connection is scoped to this browser tab. The password is used for sign-in and the browser keeps the resulting session for the tab.

Type or say **Make three 30-second clips from https://www.youtube.com/watch?v=… with English captions**. Clipswise chooses clip lengths near the requested duration and renders the video. OpenJarvis posts progress and links to the MP4 and caption files in chat. Sign in on the Clipswise website as the same account when opening a file link.

To check an existing job, say **Check Clipswise** followed by its project ID. Once a job is queued, Clipswise can continue processing after you close the Jarvis tab. It supports imports from the platforms enabled on your instance.
