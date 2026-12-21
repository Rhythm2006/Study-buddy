import type { Delivery } from "../../shared/home";
import type { Pet } from "../../shared/pets";
import PartySocket from "partysocket";
import type { LibraryEvent } from "../../shared/books";
import type { ClientMsg, ServerMsg, Snapshot } from "../../shared/protocol";

export type NetStatus = "connecting" | "online" | "offline";

export class Net {
  private socket: PartySocket | null = null;
  private helloTimer: ReturnType<typeof setTimeout> | null = null;
  private hello = { compact:true, name: "someone", look: 0, pet: "none" as Pet };

  status: NetStatus = "connecting";
  onDelivery: (message: Delivery) => void = () => {};
  private extras = { petName: "", mug: 0, offset: new Date().getTimezoneOffset() };
  personalize(petName:string, mug:number) {
    this.extras = { ...this.extras, petName, mug };
    this.send({t:"hello", ...this.hello, ...this.extras});
  }
  onGames: (s: import("../../party/games").GameView) => void = () => {};
  onJam:(jam:import("../../shared/jam").Jam|null)=>void=()=>{};
  onPhone:(message:import("../../shared/protocol").Phone)=>void=()=>{};
  onKey: (note:number)=>void=()=>{};
  onChat: (id:string,text:string)=>void=()=>{};
  onPositions: (s: import("../../shared/protocol").Positions) => void = () => {};
  onSnapshot: (s: Snapshot) => void = () => {};
  onStatus: (s: NetStatus) => void = () => {};
  onLibrary: (ev: LibraryEvent) => void = () => {};

  get online() {
    return this.status === "online" && this.socket?.readyState === WebSocket.OPEN;
  }

  connect(room: string, name: string, look: number, pet: Pet) {
    this.hello = { compact:true, name, look, pet };
    // Same-origin by default: Vite proxies /parties to the local Worker in dev,
    // and in production the Worker itself serves both the page and the rooms.
    // VITE_PARTY_HOST overrides this when the client is hosted elsewhere.
    const env = import.meta.env.VITE_PARTY_HOST as string | undefined;
    const host = env || location.host;
    const socket = new PartySocket({ host, room });
    this.socket = socket;

    socket.addEventListener("open", () => {
      this.clearHelloTimer();
      this.setStatus("online");
      this.send({ t: "hello", ...this.hello, ...this.extras });
    });
    socket.addEventListener("close", (event) => {
      if (event.code === 4003) {
        socket.close();
        location.replace(event.reason === "Already in room" ? "/?duplicate=1" : "/");
        return;
      }
      this.setStatus("connecting");
      this.armOfflineTimer();
    });
    socket.addEventListener("error", () => {
      // partysocket retries on its own; reflect it in the UI
      if (this.status === "connecting") this.setStatus("offline");
    });
    socket.addEventListener("message", (ev) => {
      try {
        const msg = JSON.parse(ev.data as string) as ServerMsg;
        if (!msg || typeof msg !== "object") return;
        if(msg.t==="key")this.onKey(msg.note);
        else if(msg.t==="phone")this.onPhone(msg);
        else if(msg.t==="jam")this.onJam(msg.jam);
        else if(msg.t==="chat")this.onChat(msg.id,msg.text);
        else if(msg.t==="positions") this.onPositions(msg);
        else if(msg.t==="games") this.onGames(msg);
        else if (msg.t === "delivery") this.onDelivery(msg);
        else if (msg.t === "snapshot") this.onSnapshot(msg);
        else if (msg.t === "library") this.onLibrary(msg);
      } catch {
        /* ignore malformed frames */
      }
    });
    this.armOfflineTimer();
  }

  setHello(name: string, look: number, pet: Pet) {
    this.hello = { compact:true, name, look, pet };
    this.send({ t: "hello", ...this.hello, ...this.extras });
  }

  send(msg: ClientMsg) {
    const socket = this.socket;
    if (!socket || socket.readyState !== WebSocket.OPEN) return false;
    socket.send(JSON.stringify(msg));
    return true;
  }

  private setStatus(s: NetStatus) {
    if (this.status === s) return;
    this.status = s;
    this.onStatus(s);
  }

  private armOfflineTimer() {
    this.clearHelloTimer();
    this.helloTimer = setTimeout(() => {
      if (this.status !== "online") this.setStatus("offline");
    }, 2500);
  }

  private clearHelloTimer() {
    if (this.helloTimer) clearTimeout(this.helloTimer);
    this.helloTimer = null;
  }
}
