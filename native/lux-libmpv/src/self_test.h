// Smoke test only: starts mpv without video or audio output and reports which
// library file was loaded. Included by addon.cc after load_libmpv().
#pragma once

static Napi::Value loaded_library_path(Napi::Env env) {
#ifdef _WIN32
  wchar_t buffer[32768];
  const DWORD length = GetModuleFileNameW(g_lib, buffer, 32768);
  return Napi::String::New(env, reinterpret_cast<const char16_t *>(buffer), static_cast<size_t>(length));
#else
  Dl_info info{};
  void *symbol = sym("mpv_create");
  if (symbol && dladdr(symbol, &info) && info.dli_fname) {
    return Napi::String::New(env, info.dli_fname);
  }
  return Napi::String::New(env, "");
#endif
}

static Napi::Value SelfTest(const Napi::CallbackInfo &info) {
  Napi::Env env = info.Env();
  Napi::Object out = Napi::Object::New(env);
  const auto fail = [&](const char *step) {
    out.Set("ok", Napi::Boolean::New(env, false));
    out.Set("step", Napi::String::New(env, step));
    return out;
  };
  if (!load_libmpv()) return fail("load");
  out.Set("libraryPath", loaded_library_path(env));
  if (!g_api.set_option_string || !g_api.get_property_string || !g_api.free) return fail("symbols");

  mpv_handle *ctx = g_api.create();
  if (!ctx) return fail("create");
  const char *options[][2] = {
      {"config", "no"}, {"load-scripts", "no"}, {"ytdl", "no"},
      {"terminal", "no"}, {"vo", "null"}, {"ao", "null"},
  };
  for (const auto &option : options) {
    if (g_api.set_option_string(ctx, option[0], option[1]) < 0) {
      g_api.terminate_destroy(ctx);
      return fail(option[0]);
    }
  }
  if (g_api.initialize(ctx) < 0) {
    g_api.terminate_destroy(ctx);
    return fail("initialize");
  }
  char *version = g_api.get_property_string(ctx, "mpv-version");
  if (!version) {
    g_api.terminate_destroy(ctx);
    return fail("mpv-version");
  }
  out.Set("version", Napi::String::New(env, version));
  g_api.free(version);
  g_api.terminate_destroy(ctx);
  out.Set("ok", Napi::Boolean::New(env, true));
  return out;
}
