#pragma once
#include <SDL.h>
#include "engine/rectangle.hpp"
namespace devilution {
struct Display {
    SDL_Window *ghMainWnd = nullptr;
    SDL_Renderer *renderer = nullptr;
    Size windowSize{}, drawable{};
    void SpawnWindow(const char *title, Size requested, bool hidden);
    void ReinitializeRenderer();
    bool FetchMessage(SDL_Event &event);
    void FreeRenderer();
    ~Display();
};
} // namespace devilution
