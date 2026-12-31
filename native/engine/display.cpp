// Modified by Gloamvault from DevilutionX cc73da31, Source/utils/display.cpp
// and Source/engine/events.cpp. SDL2 branch, local display state, RGBA output.
// See LICENSE.md. No original-game option, controller mapping or archive globals.
#include "display.hpp"
#include "utils/is_of.hpp"
#include <stdexcept>
namespace devilution {
static void ErrSdl() { throw std::runtime_error(SDL_GetError()); }
static Size GetPreferredWindowSize(Size requested) {
    SDL_DisplayMode mode;
    if (SDL_GetDesktopDisplayMode(0, &mode) != 0)
        ErrSdl();
    if (requested.width && requested.height)
        return requested;
    int width = 1280, height = 800;
    const float wFactor = float(mode.w) / width, hFactor = float(mode.h) / height;
    if (wFactor > hFactor)
        width = mode.w * height / mode.h;
    else
        height = mode.h * width / mode.w;
    const double scale = std::min({1., .86 * mode.w / width, .86 * mode.h / height});
    return {int(width * scale), int(height * scale)};
}
void Display::SpawnWindow(const char *title, Size requested, bool hidden) {
    SDL_SetHint(SDL_HINT_IME_INTERNAL_EDITING, "1");
    SDL_SetHint(SDL_HINT_TOUCH_MOUSE_EVENTS, "0");
    SDL_SetHint(SDL_HINT_MOUSE_TOUCH_EVENTS, "0");
    SDL_SetHint(SDL_HINT_ACCELEROMETER_AS_JOYSTICK, "0");
    SDL_SetHint(SDL_HINT_GAMECONTROLLER_USE_BUTTON_LABELS, "0");
    SDL_SetHint(SDL_HINT_ORIENTATIONS, "LandscapeLeft LandscapeRight Portrait PortraitUpsideDown");
    if (SDL_Init(SDL_INIT_VIDEO | SDL_INIT_GAMECONTROLLER | SDL_INIT_JOYSTICK) < 0)
        ErrSdl();
    windowSize = GetPreferredWindowSize(requested);
    int flags = SDL_WINDOW_ALLOW_HIGHDPI | SDL_WINDOW_RESIZABLE;
    if (hidden)
        flags |= SDL_WINDOW_HIDDEN;
    ghMainWnd = SDL_CreateWindow(title, SDL_WINDOWPOS_CENTERED, SDL_WINDOWPOS_CENTERED, windowSize.width,
                                 windowSize.height, flags);
    if (!ghMainWnd)
        ErrSdl();
    SDL_SetWindowMinimumSize(ghMainWnd, 320, 300);
    SDL_SetHint(SDL_HINT_RENDER_SCALE_QUALITY, "1");
    ReinitializeRenderer();
}
void Display::ReinitializeRenderer() {
    if (!ghMainWnd)
        return;
    if (!renderer) {
        SDL_DestroyWindowSurface(ghMainWnd);
        renderer = SDL_CreateRenderer(ghMainWnd, -1, 0);
        if (!renderer)
            ErrSdl();
        SDL_RenderSetVSync(renderer, 1);
    }
    SDL_GetWindowSize(ghMainWnd, &windowSize.width, &windowSize.height);
    if (SDL_GetRendererOutputSize(renderer, &drawable.width, &drawable.height) < 0)
        ErrSdl();
    if (windowSize.width > 0 && windowSize.height > 0 &&
        SDL_RenderSetLogicalSize(renderer, windowSize.width, windowSize.height) < 0)
        ErrSdl();
}
bool Display::FetchMessage(SDL_Event &event) {
    SDL_Event e;
    while (SDL_PollEvent(&e)) {
        if (IsAnyOf(e.type, SDL_KEYDOWN, SDL_KEYUP) && e.key.keysym.sym == SDLK_UNKNOWN)
            continue;
        if (IsAnyOf(e.type, SDL_MOUSEBUTTONDOWN, SDL_MOUSEBUTTONUP) && e.button.which == SDL_TOUCH_MOUSEID)
            continue;
        if (e.type == SDL_MOUSEMOTION && e.motion.which == SDL_TOUCH_MOUSEID)
            continue;
        if (e.type == SDL_MOUSEWHEEL && e.wheel.which == SDL_TOUCH_MOUSEID)
            continue;
        if (e.type == SDL_WINDOWEVENT && IsAnyOf(e.window.event, SDL_WINDOWEVENT_SIZE_CHANGED,
                                                 SDL_WINDOWEVENT_DISPLAY_CHANGED, SDL_WINDOWEVENT_RESTORED))
            ReinitializeRenderer();
        event = e;
        return true;
    }
    return false;
}
void Display::FreeRenderer() {
    if (!renderer)
        return;
    SDL_DestroyRenderer(renderer);
    renderer = nullptr;
}
Display::~Display() {
    FreeRenderer();
    if (ghMainWnd)
        SDL_DestroyWindow(ghMainWnd);
    SDL_Quit();
}
} // namespace devilution
