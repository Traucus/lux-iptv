// In-process libmpv via dlopen/LoadLibrary. Never spawn mpv.exe.
#include <napi.h>
#include <cstdint>
#include <atomic>
#include <chrono>
#include <condition_variable>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <deque>
#include <mutex>
#include <string>
#include <thread>
#include <vector>

#ifdef _WIN32
#include <windows.h>
#else
#include <dlfcn.h>
#endif

enum mpv_format {
  MPV_FORMAT_NONE = 0,
  MPV_FORMAT_STRING = 1,
  MPV_FORMAT_FLAG = 3,
  MPV_FORMAT_INT64 = 4,
  MPV_FORMAT_DOUBLE = 5,
  MPV_FORMAT_NODE = 6,
  MPV_FORMAT_NODE_ARRAY = 7,
  MPV_FORMAT_NODE_MAP = 8
};

struct mpv_node_list;
struct mpv_byte_array;
struct mpv_handle;

struct mpv_node {
  union {
    char *string;
    int flag;
    int64_t int64;
    double double_;
    mpv_node_list *list;
    mpv_byte_array *ba;
  } u;
  mpv_format format;
};

struct mpv_node_list {
  int num;
  mpv_node *values;
  char **keys;
};

typedef mpv_handle *(*mpv_create_fn)();
typedef int (*mpv_initialize_fn)(mpv_handle *);
typedef int (*mpv_command_fn)(mpv_handle *, const char **);
typedef int (*mpv_set_option_string_fn)(mpv_handle *, const char *, const char *);
typedef int (*mpv_set_option_fn)(mpv_handle *, const char *, mpv_format, void *);
typedef int (*mpv_set_property_string_fn)(mpv_handle *, const char *, const char *);
typedef char *(*mpv_get_property_string_fn)(mpv_handle *, const char *);
typedef int (*mpv_get_property_fn)(mpv_handle *, const char *, mpv_format, void *);
typedef void (*mpv_free_fn)(void *);
typedef void (*mpv_free_node_contents_fn)(mpv_node *);
typedef void (*mpv_terminate_destroy_fn)(mpv_handle *);

struct mpv_event {
  int event_id;
  int error;
  uint64_t reply_userdata;
  void *data;
};

typedef mpv_event *(*mpv_wait_event_fn)(mpv_handle *, double);
typedef int (*mpv_request_log_messages_fn)(mpv_handle *, const char *);

// Leading fields of the event payloads in libmpv's client API.
struct mpv_event_log_message {
  const char *prefix;
  const char *level;
  const char *text;
};

struct mpv_event_end_file {
  int reason;
  int error;
};

struct MpvApi {
  mpv_create_fn create = nullptr;
  mpv_initialize_fn initialize = nullptr;
  mpv_command_fn command = nullptr;
  mpv_set_option_string_fn set_option_string = nullptr;
  mpv_set_option_fn set_option = nullptr;
  mpv_set_property_string_fn set_property_string = nullptr;
  mpv_get_property_string_fn get_property_string = nullptr;
  mpv_get_property_fn get_property = nullptr;
  mpv_free_fn free = nullptr;
  mpv_free_node_contents_fn free_node_contents = nullptr;
  mpv_terminate_destroy_fn terminate_destroy = nullptr;
  mpv_wait_event_fn wait_event = nullptr;
  mpv_request_log_messages_fn request_log_messages = nullptr;
};

static MpvApi g_api;
// Messages kept until the app collects them; older ones are dropped first.
static constexpr size_t kMaxLogLines = 3000;
static constexpr int kNetworkTimeoutSec = 30;
static constexpr int kOpenWaitSec = 32;
#ifdef _WIN32
static HMODULE g_lib = nullptr;
#else
static void *g_lib = nullptr;
#endif

static void *sym(const char *name) {
#ifdef _WIN32
  return reinterpret_cast<void *>(GetProcAddress(g_lib, name));
#else
  return dlsym(g_lib, name);
#endif
}

static bool load_libmpv() {
  if (g_lib) return true;
  const char *dir = std::getenv("LUX_LIBMPV_DIR");
  std::vector<std::string> names;
#ifdef _WIN32
  if (dir && dir[0]) {
    names.push_back(std::string(dir) + "\\libmpv-2.dll");
    names.push_back(std::string(dir) + "\\mpv-2.dll");
  }
  names.emplace_back("libmpv-2.dll");
  names.emplace_back("mpv-2.dll");
#else
  if (dir && dir[0]) {
    names.push_back(std::string(dir) + "/libmpv.so.2");
    names.push_back(std::string(dir) + "/libmpv.so");
  }
  names.emplace_back("libmpv.so.2");
  names.emplace_back("libmpv.so");
#endif
  for (const auto &name : names) {
#ifdef _WIN32
    g_lib = LoadLibraryA(name.c_str());
#else
    g_lib = dlopen(name.c_str(), RTLD_NOW | RTLD_LOCAL);
#endif
    if (g_lib) break;
  }
  if (!g_lib) return false;
  g_api.create = reinterpret_cast<mpv_create_fn>(sym("mpv_create"));
  g_api.initialize = reinterpret_cast<mpv_initialize_fn>(sym("mpv_initialize"));
  g_api.command = reinterpret_cast<mpv_command_fn>(sym("mpv_command"));
  g_api.set_option_string = reinterpret_cast<mpv_set_option_string_fn>(sym("mpv_set_option_string"));
  g_api.set_option = reinterpret_cast<mpv_set_option_fn>(sym("mpv_set_option"));
  g_api.set_property_string = reinterpret_cast<mpv_set_property_string_fn>(sym("mpv_set_property_string"));
  g_api.get_property_string = reinterpret_cast<mpv_get_property_string_fn>(sym("mpv_get_property_string"));
  g_api.get_property = reinterpret_cast<mpv_get_property_fn>(sym("mpv_get_property"));
  g_api.free = reinterpret_cast<mpv_free_fn>(sym("mpv_free"));
  g_api.free_node_contents = reinterpret_cast<mpv_free_node_contents_fn>(sym("mpv_free_node_contents"));
  g_api.terminate_destroy = reinterpret_cast<mpv_terminate_destroy_fn>(sym("mpv_terminate_destroy"));
  g_api.wait_event = reinterpret_cast<mpv_wait_event_fn>(sym("mpv_wait_event"));
  g_api.request_log_messages =
      reinterpret_cast<mpv_request_log_messages_fn>(sym("mpv_request_log_messages"));
  return g_api.create && g_api.initialize && g_api.command && g_api.terminate_destroy && g_api.wait_event;
}

#ifdef _WIN32
static ATOM g_embed_atom = 0;
static const char kEmbedClass[] = "LuxLibmpvEmbed";
// A hidden surface is parked outside the parent: nothing is drawn or clipped,
// and mpv keeps a real size instead of a 0x0 one.
static constexpr int kParkedX = -32000;
static constexpr int kParkedY = -32000;
static constexpr int kParkedWidth = 640;
static constexpr int kParkedHeight = 360;

static HWND create_embed_hwnd(HWND parent) {
  if (!parent) return nullptr;
  if (!g_embed_atom) {
    WNDCLASSA wc{};
    wc.lpfnWndProc = DefWindowProcA;
    wc.hInstance = GetModuleHandleA(nullptr);
    wc.lpszClassName = kEmbedClass;
    wc.hbrBackground = static_cast<HBRUSH>(GetStockObject(BLACK_BRUSH));
    wc.style = CS_OWNDC;
    g_embed_atom = RegisterClassA(&wc);
  }
  const LONG_PTR style = GetWindowLongPtrA(parent, GWL_STYLE);
  SetWindowLongPtrA(parent, GWL_STYLE, style | WS_CLIPCHILDREN);
  // WS_DISABLED: Windows hands mouse input over a disabled child to its parent,
  // so the application keeps receiving it and the video never takes focus.
  // The app places the window afterwards through setSurface.
  HWND hwnd = CreateWindowExA(
      WS_EX_NOACTIVATE,
      kEmbedClass,
      "",
      WS_CHILD | WS_VISIBLE | WS_CLIPSIBLINGS | WS_DISABLED,
      kParkedX,
      kParkedY,
      kParkedWidth,
      kParkedHeight,
      parent,
      nullptr,
      GetModuleHandleA(nullptr),
      nullptr);
  std::fprintf(stderr, "[lux-libmpv] embed hwnd=%p parent=%p\n", hwnd, parent);
  std::fflush(stderr);
  return hwnd;
}

static HWND hwnd_from_buffer(const Napi::Buffer<uint8_t> &buf) {
  if (buf.Length() >= 8) {
    uint64_t raw = 0;
    std::memcpy(&raw, buf.Data(), 8);
    return reinterpret_cast<HWND>(static_cast<uintptr_t>(raw));
  }
  if (buf.Length() >= 4) {
    uint32_t raw = 0;
    std::memcpy(&raw, buf.Data(), 4);
    return reinterpret_cast<HWND>(static_cast<uintptr_t>(raw));
  }
  return nullptr;
}
#endif

enum class OpenState { Idle, Pending, Loaded, Failed };

class Session;

class OpenWaitWorker : public Napi::AsyncWorker {
 public:
  OpenWaitWorker(Napi::Env env, Session *session, Napi::Promise::Deferred deferred,
                 int timeout_sec, unsigned load)
      : Napi::AsyncWorker(env), session_(session), deferred_(deferred),
        timeout_sec_(timeout_sec), load_(load) {}

  void Execute() override;
  void OnOK() override;
  void OnError(const Napi::Error &error) override;

 private:
  Session *session_;
  Napi::Promise::Deferred deferred_;
  int timeout_sec_;
  unsigned load_;
  bool ok_ = false;
};

class Session : public Napi::ObjectWrap<Session> {
 public:
  static Napi::Function Init(Napi::Env env) {
    return DefineClass(env, "Session", {
      InstanceMethod("play", &Session::Play),
      InstanceMethod("stop", &Session::Stop),
      InstanceMethod("setOptions", &Session::SetOptions),
      InstanceMethod("getTrackList", &Session::GetTrackList),
      InstanceMethod("setProperty", &Session::SetProperty),
      InstanceMethod("getProperty", &Session::GetProperty),
      InstanceMethod("command", &Session::Command),
      InstanceMethod("setSurface", &Session::SetSurface),
      InstanceMethod("drainLog", &Session::DrainLog),
      InstanceMethod("getEndFile", &Session::GetEndFile),
    });
  }

  Session(const Napi::CallbackInfo &info)
      : Napi::ObjectWrap<Session>(info), ctx_(nullptr), initialized_(false) {
    if (!load_libmpv()) return;
    ctx_ = g_api.create();
    apply_base_options();
  }

  ~Session() {
    stop_pump();
#ifdef _WIN32
    destroy_embed();
#endif
    if (ctx_ && g_api.terminate_destroy) g_api.terminate_destroy(ctx_);
    ctx_ = nullptr;
  }

  bool ok() const { return ctx_ != nullptr; }

  bool WaitUntilOpen(int timeout_sec, unsigned load) {
    std::unique_lock<std::mutex> lock(mu_);
    cv_.wait_for(lock, std::chrono::seconds(timeout_sec), [this] { return open_ != OpenState::Pending; });
    // A load reported as failed must not start playing later. mpv's own network
    // timeout does not end a server that stays silent, so the wait ends it here.
    // A newer load is not this one's to stop. Holding mu_ keeps ctx_ alive.
    if (open_ == OpenState::Pending && load == load_seq_ && ctx_ && g_api.command) {
      const char *cmd[] = {"stop", nullptr};
      g_api.command(ctx_, cmd);
      open_ = OpenState::Failed;
      cv_.notify_all();
    }
    return open_ == OpenState::Loaded;
  }

  private:
  mpv_handle *ctx_;
  bool initialized_;
  std::atomic<bool> pump_run_{false};
  std::thread pump_;
  std::mutex mu_;
  std::condition_variable cv_;
  OpenState open_ = OpenState::Idle;
  // Counts the loads, to tell whose wait is whose. Guarded by mu_.
  unsigned load_seq_ = 0;
  // Last end-file after a successful open; -1 while none. Guarded by mu_.
  int end_reason_ = -1;
  int end_error_ = 0;
  static constexpr int kEndReasonError = 4;
  static constexpr int kEndReasonStop = 2;
  static constexpr int kEndReasonRedirect = 5;

  void clear_end() {
    std::lock_guard<std::mutex> lock(mu_);
    end_reason_ = -1;
    end_error_ = 0;
  }
  // Where the app wants the video, in physical pixels of the parent client area.
  // It outlives the window, which is recreated on every stop.
  struct Surface {
    int x = 0;
    int y = 0;
    int width = 0;
    int height = 0;
    bool visible = false;
  };
  Surface surface_;
  std::mutex log_mu_;
  std::deque<std::string> log_;
  size_t log_dropped_ = 0;

  void push_log(std::string line) {
    while (!line.empty() && (line.back() == '\n' || line.back() == '\r')) line.pop_back();
    std::lock_guard<std::mutex> lock(log_mu_);
    if (log_.size() >= kMaxLogLines) {
      log_.pop_front();
      log_dropped_++;
    }
    log_.push_back(std::move(line));
  }

  void record_event(const mpv_event *ev) {
    if (ev->event_id == 2 && ev->data) {
      const auto *message = static_cast<const mpv_event_log_message *>(ev->data);
      if (message->prefix && message->level && message->text) {
        push_log(std::string(message->prefix) + " " + message->level + ": " + message->text);
      }
    } else if (ev->event_id == 7 && ev->data) {
      const auto *end = static_cast<const mpv_event_end_file *>(ev->data);
      push_log("event end-file reason=" + std::to_string(end->reason) +
               " error=" + std::to_string(end->error));
    } else if (ev->event_id == 8) {
      push_log("event file-loaded");
    }
  }
#ifdef _WIN32
  HWND embed_ = nullptr;

  void apply_surface() {
    if (!embed_) return;
    if (!surface_.visible || surface_.width <= 0 || surface_.height <= 0) {
      SetWindowPos(embed_, HWND_BOTTOM, kParkedX, kParkedY, kParkedWidth, kParkedHeight,
                   SWP_NOACTIVATE);
      return;
    }
    SetWindowPos(embed_, HWND_TOP, surface_.x, surface_.y, surface_.width, surface_.height,
                 SWP_NOACTIVATE | SWP_SHOWWINDOW);
  }

  void destroy_embed() {
    if (embed_) {
      DestroyWindow(embed_);
      embed_ = nullptr;
    }
  }
#endif

  void apply_base_options() {
    if (!ctx_ || !g_api.set_option_string) return;
    g_api.set_option_string(ctx_, "config", "no");
    g_api.set_option_string(ctx_, "load-scripts", "no");
    g_api.set_option_string(ctx_, "ytdl", "no");
    g_api.set_option_string(ctx_, "osc", "no");
    // Tags name the content, and the app never shows them.
    g_api.set_option_string(ctx_, "display-tags", "");
    // The application owns the mouse and the keyboard.
    g_api.set_option_string(ctx_, "input-default-bindings", "no");
    g_api.set_option_string(ctx_, "input-vo-keyboard", "no");
    g_api.set_option_string(ctx_, "input-cursor", "no");
    g_api.set_option_string(ctx_, "user-agent",
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36");
  }

  void fail_pending_open() {
    std::lock_guard<std::mutex> lock(mu_);
    if (open_ == OpenState::Pending) {
      open_ = OpenState::Failed;
      cv_.notify_all();
    } else {
      open_ = OpenState::Idle;
    }
  }

  void recreate_handle() {
    fail_pending_open();
    if (ctx_ && g_api.command) {
      const char *cmd[] = {"stop", nullptr};
      g_api.command(ctx_, cmd);
    }
    stop_pump();
#ifdef _WIN32
    destroy_embed();
#endif
    if (ctx_ && g_api.terminate_destroy) g_api.terminate_destroy(ctx_);
    ctx_ = g_api.create ? g_api.create() : nullptr;
    initialized_ = false;
    apply_base_options();
  }

  void start_pump() {
    if (!g_api.wait_event || pump_.joinable()) return;
    pump_run_ = true;
    pump_ = std::thread([this]() {
      std::fprintf(stderr, "[lux-libmpv] event pump start\n");
      std::fflush(stderr);
      while (pump_run_ && ctx_ && g_api.wait_event) {
        mpv_event *ev = g_api.wait_event(ctx_, 0.05);
        if (!ev || ev->event_id == 0) continue;
        record_event(ev);
        if (ev->event_id == 8) {
          std::lock_guard<std::mutex> lock(mu_);
          open_ = OpenState::Loaded;
          cv_.notify_all();
        } else if (ev->event_id == 7) {
          const auto *end = static_cast<const mpv_event_end_file *>(ev->data);
          const int reason = end ? end->reason : kEndReasonError;
          // A stop or redirect is the previous file making room, not a failure.
          if (reason == kEndReasonStop || reason == kEndReasonRedirect) continue;
          std::lock_guard<std::mutex> lock(mu_);
          if (open_ == OpenState::Pending) {
            open_ = OpenState::Failed;
            cv_.notify_all();
          } else if (open_ == OpenState::Loaded) {
            end_reason_ = reason;
            end_error_ = end ? end->error : 0;
          }
        }
      }
      std::fprintf(stderr, "[lux-libmpv] event pump stop\n");
      std::fflush(stderr);
    });
  }

  void stop_pump() {
    pump_run_ = false;
    if (pump_.joinable()) pump_.join();
  }

  bool ensure_initialized(void *parent_hwnd) {
    if (!ctx_) return false;
    if (initialized_) {
#ifdef _WIN32
      apply_surface();
#else
      (void)parent_hwnd;
#endif
      return true;
    }
#ifdef _WIN32
    HWND parent = static_cast<HWND>(parent_hwnd);
    if (parent && g_api.set_option) {
      destroy_embed();
      embed_ = create_embed_hwnd(parent);
      if (embed_) {
        apply_surface();
        int64_t wid = reinterpret_cast<int64_t>(embed_);
        g_api.set_option(ctx_, "wid", MPV_FORMAT_INT64, &wid);
      }
    }
    if (g_api.set_option_string) {
      // Without a window the caller's output stays: the smoke test asks for none.
      if (embed_) {
        g_api.set_option_string(ctx_, "vo", "gpu");
      }
    }
#else
    (void)parent_hwnd;
#endif
    if (g_api.set_option_string) {
      // Nothing is printed: mpv's messages name the stream, which names the account.
      g_api.set_option_string(ctx_, "terminal", "no");
      g_api.set_option_string(ctx_, "network-timeout", std::to_string(kNetworkTimeoutSec).c_str());
    }
    const int init = g_api.initialize(ctx_);
    std::fprintf(stderr, "[lux-libmpv] initialize=%d\n", init);
    std::fflush(stderr);
    if (init < 0) {
      g_api.terminate_destroy(ctx_);
      ctx_ = nullptr;
      return false;
    }
    initialized_ = true;
    if (g_api.request_log_messages) g_api.request_log_messages(ctx_, "v");
    start_pump();
    return true;
  }

  Napi::Value Play(const Napi::CallbackInfo &info) {
    Napi::Env env = info.Env();
    if (!ctx_ || info.Length() < 1 || !info[0].IsString()) return env.Undefined();
    std::string url = info[0].As<Napi::String>().Utf8Value();
    if (info.Length() >= 2 && info[1].IsObject() && g_api.set_option_string) {
      Napi::Object headers = info[1].As<Napi::Object>();
      Napi::Array keys = headers.GetPropertyNames();
      std::string joined;
      for (uint32_t i = 0; i < keys.Length(); i++) {
        std::string key = keys.Get(i).ToString().Utf8Value();
        std::string val = headers.Get(key).ToString().Utf8Value();
        if (!joined.empty()) joined += "\r\n";
        joined += key + ": " + val;
      }
      if (!joined.empty()) {
        g_api.set_option_string(ctx_, "http-header-fields", joined.c_str());
      }
    }
    void *parent_hwnd = nullptr;
#ifdef _WIN32
    if (info.Length() >= 3 && info[2].IsBuffer()) {
      parent_hwnd = hwnd_from_buffer(info[2].As<Napi::Buffer<uint8_t>>());
    }
#endif
    if (!ensure_initialized(parent_hwnd)) {
      std::fprintf(stderr, "[lux-libmpv] initialize failed\n");
      std::fflush(stderr);
      return Napi::Boolean::New(env, false);
    }
    // Optional 4th argument: how long this load may take to open.
    int timeout_sec = kOpenWaitSec;
    if (info.Length() >= 4 && info[3].IsNumber()) {
      const int asked = info[3].As<Napi::Number>().Int32Value();
      if (asked > 0 && asked < kOpenWaitSec) timeout_sec = asked;
    }
    unsigned load = 0;
    {
      std::lock_guard<std::mutex> lock(mu_);
      load = ++load_seq_;
      open_ = OpenState::Pending;
      end_reason_ = -1;
      end_error_ = 0;
    }
    const char *cmd[] = {"loadfile", url.c_str(), nullptr};
    const int loaded = g_api.command(ctx_, cmd);
    std::fprintf(stderr, "[lux-libmpv] loadfile=%d\n", loaded);
    std::fflush(stderr);
    if (loaded < 0) return Napi::Boolean::New(env, false);
    Napi::Promise::Deferred deferred = Napi::Promise::Deferred::New(env);
    auto *worker = new OpenWaitWorker(env, this, deferred, timeout_sec, load);
    worker->Queue();
    return deferred.Promise();
  }

  Napi::Value Stop(const Napi::CallbackInfo &info) {
    recreate_handle();
    clear_end();
    return info.Env().Undefined();
  }

  /** `{reason, error}` of the last end-file after a successful open, or undefined. */
  Napi::Value GetEndFile(const Napi::CallbackInfo &info) {
    Napi::Env env = info.Env();
    std::lock_guard<std::mutex> lock(mu_);
    if (end_reason_ < 0) return env.Undefined();
    Napi::Object out = Napi::Object::New(env);
    out.Set("reason", Napi::Number::New(env, end_reason_));
    out.Set("error", Napi::Number::New(env, end_error_));
    return out;
  }

  Napi::Value SetOptions(const Napi::CallbackInfo &info) {
    Napi::Env env = info.Env();
    if (!ctx_ || !g_api.set_option_string || info.Length() < 1 || !info[0].IsObject()) {
      return env.Undefined();
    }
    Napi::Object opts = info[0].As<Napi::Object>();
    Napi::Array keys = opts.GetPropertyNames();
    for (uint32_t i = 0; i < keys.Length(); i++) {
      std::string key = keys.Get(i).ToString().Utf8Value();
      std::string val = opts.Get(key).ToString().Utf8Value();
      g_api.set_option_string(ctx_, key.c_str(), val.c_str());
    }
    return env.Undefined();
  }

  Napi::Value SetProperty(const Napi::CallbackInfo &info) {
    Napi::Env env = info.Env();
    if (!ctx_ || !g_api.set_property_string || info.Length() < 2 || !info[0].IsString()) {
      return Napi::Boolean::New(env, false);
    }
    std::string name = info[0].As<Napi::String>().Utf8Value();
    std::string val = info[1].ToString().Utf8Value();
    return Napi::Boolean::New(env, g_api.set_property_string(ctx_, name.c_str(), val.c_str()) >= 0);
  }

  Napi::Value GetProperty(const Napi::CallbackInfo &info) {
    Napi::Env env = info.Env();
    if (!ctx_ || !g_api.get_property_string || info.Length() < 1 || !info[0].IsString()) {
      return env.Undefined();
    }
    std::string name = info[0].As<Napi::String>().Utf8Value();
    char *raw = g_api.get_property_string(ctx_, name.c_str());
    if (!raw) return env.Undefined();
    Napi::String out = Napi::String::New(env, raw);
    if (g_api.free) g_api.free(raw);
    return out;
  }

  Napi::Value DrainLog(const Napi::CallbackInfo &info) {
    Napi::Env env = info.Env();
    std::deque<std::string> lines;
    size_t dropped = 0;
    {
      std::lock_guard<std::mutex> lock(log_mu_);
      lines.swap(log_);
      std::swap(dropped, log_dropped_);
    }
    Napi::Array out = Napi::Array::New(env);
    uint32_t n = 0;
    if (dropped > 0) {
      out.Set(n++, Napi::String::New(env, "(" + std::to_string(dropped) + " lines dropped)"));
    }
    for (const auto &line : lines) out.Set(n++, Napi::String::New(env, line));
    return out;
  }

  Napi::Value SetSurface(const Napi::CallbackInfo &info) {
    Napi::Env env = info.Env();
    if (info.Length() < 1 || !info[0].IsObject()) return env.Undefined();
    Napi::Object rect = info[0].As<Napi::Object>();
    surface_.x = rect.Get("x").ToNumber().Int32Value();
    surface_.y = rect.Get("y").ToNumber().Int32Value();
    surface_.width = rect.Get("width").ToNumber().Int32Value();
    surface_.height = rect.Get("height").ToNumber().Int32Value();
    surface_.visible = rect.Get("visible").ToBoolean();
#ifdef _WIN32
    apply_surface();
#endif
    return env.Undefined();
  }

  Napi::Value Command(const Napi::CallbackInfo &info) {
    Napi::Env env = info.Env();
    if (!ctx_ || info.Length() < 1 || !info[0].IsArray()) return Napi::Boolean::New(env, false);
    Napi::Array arr = info[0].As<Napi::Array>();
    std::vector<std::string> owned;
    std::vector<const char *> args;
    owned.reserve(arr.Length());
    for (uint32_t i = 0; i < arr.Length(); i++) {
      owned.push_back(arr.Get(i).ToString().Utf8Value());
    }
    for (const auto &s : owned) args.push_back(s.c_str());
    args.push_back(nullptr);
    return Napi::Boolean::New(env, g_api.command(ctx_, args.data()) >= 0);
  }

  Napi::Value GetTrackList(const Napi::CallbackInfo &info) {
    Napi::Env env = info.Env();
    Napi::Array out = Napi::Array::New(env);
    if (!ctx_ || !g_api.get_property || !g_api.free_node_contents) return out;
    mpv_node node{};
    if (g_api.get_property(ctx_, "track-list", MPV_FORMAT_NODE, &node) < 0) return out;
    if (node.format == MPV_FORMAT_NODE_ARRAY && node.u.list) {
      mpv_node_list *list = node.u.list;
      uint32_t n = 0;
      for (int i = 0; i < list->num; i++) {
        mpv_node &item = list->values[i];
        if (item.format != MPV_FORMAT_NODE_MAP || !item.u.list) continue;
        Napi::Object track = Napi::Object::New(env);
        mpv_node_list *map = item.u.list;
        for (int k = 0; k < map->num; k++) {
          const char *key = map->keys ? map->keys[k] : nullptr;
          if (!key) continue;
          mpv_node &val = map->values[k];
          if (std::strcmp(key, "id") == 0 && val.format == MPV_FORMAT_INT64) {
            track.Set("id", Napi::Number::New(env, static_cast<double>(val.u.int64)));
          } else if (std::strcmp(key, "type") == 0 && val.format == MPV_FORMAT_STRING && val.u.string) {
            track.Set("type", Napi::String::New(env, val.u.string));
          } else if (std::strcmp(key, "title") == 0 && val.format == MPV_FORMAT_STRING && val.u.string) {
            track.Set("title", Napi::String::New(env, val.u.string));
          } else if (std::strcmp(key, "lang") == 0 && val.format == MPV_FORMAT_STRING && val.u.string) {
            track.Set("lang", Napi::String::New(env, val.u.string));
          } else if (std::strcmp(key, "selected") == 0 && val.format == MPV_FORMAT_FLAG) {
            track.Set("selected", Napi::Boolean::New(env, val.u.flag != 0));
          }
        }
        out.Set(n++, track);
      }
    }
    g_api.free_node_contents(&node);
    return out;
  }
};

void OpenWaitWorker::Execute() {
  ok_ = session_ != nullptr && session_->WaitUntilOpen(timeout_sec_, load_);
}

void OpenWaitWorker::OnOK() {
  std::fprintf(stderr, "[lux-libmpv] open=%s\n", ok_ ? "loaded" : "failed");
  std::fflush(stderr);
  deferred_.Resolve(Napi::Boolean::New(Env(), ok_));
}

void OpenWaitWorker::OnError(const Napi::Error &error) {
  std::fprintf(stderr, "[lux-libmpv] open=failed\n");
  std::fflush(stderr);
  deferred_.Reject(error.Value());
}

#include "self_test.h"

static Napi::FunctionReference g_ctor;

static Napi::Value Create(const Napi::CallbackInfo &info) {
  Napi::Env env = info.Env();
  if (!load_libmpv()) return env.Null();
  Napi::Object session = g_ctor.New({});
  Session *wrap = Napi::ObjectWrap<Session>::Unwrap(session);
  if (!wrap || !wrap->ok()) return env.Null();
  return session;
}

static Napi::Object InitAll(Napi::Env env, Napi::Object exports) {
  g_ctor = Napi::Persistent(Session::Init(env));
  g_ctor.SuppressDestruct();
  exports.Set("create", Napi::Function::New(env, Create));
  exports.Set("selfTest", Napi::Function::New(env, SelfTest));
  return exports;
}

NODE_API_MODULE(lux_libmpv, InitAll)
