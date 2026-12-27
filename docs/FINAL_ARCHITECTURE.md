# Runtime boundaries

Render serves one origin from the locked Node build. Classic keeps index.html and mp.html. The new client uses the existing guest and Google session module and a dedicated /royale namespace on /mp-socket. Only the server accesses service credentials. Keep one instance until room ownership is coordinated across processes.

Clients submit bounded directions and actions. A fixed-step room owns collision, gravity, follower selection, cooldowns, clock and scoring. Clients reconstruct visitors from the same tick and seed. A hidden guest occupies a visitor slot, so the opposing client receives no player transform during cover. Persistence uses the existing MpStore boundary. PostgreSQL is required for durable online accounts.

Keep dependency versions locked. Reference APIs include [Three GLTFLoader](https://threejs.org/docs/pages/GLTFLoader.html), [Socket.IO namespaces](https://socket.io/docs/v4/namespaces/) and [Supabase Google](https://supabase.com/docs/guides/auth/social-login/auth-google). Flat plaza collision uses analytical swept steps against expanded rectangles. Stairs and interiors will need a general character controller.
