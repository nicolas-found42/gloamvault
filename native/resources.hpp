#pragma once
#include "display.hpp"
#include "vigil.hpp"
#include <CommonCrypto/CommonDigest.h>
#include <AppKit/AppKit.h>
#include <png.h>
#include <filesystem>
#include <map>
#include <sstream>
#include <iomanip>
#include <iostream>
#include <memory>
namespace gv {
using namespace devilution;
using Texture = std::unique_ptr<SDL_Texture, decltype(&SDL_DestroyTexture)>;
using Bytes = std::vector<unsigned char>;
struct Image {
    Texture texture{nullptr, SDL_DestroyTexture};
    int w = 0, h = 0;
    std::vector<bool> coverage;
    bool opaque(int x, int y) const { return x >= 0 && x < w && y >= 0 && y < h && coverage.at(y * w + x); }
    Image() = default;
    // Text is drawn by AppKit into premultiplied pixels. The sprite package
    // takes a separate straight-RGBA path to preserve translucent edges.
    Image(SDL_Renderer *r, CGImageRef image) {
        if (!image)
            throw std::runtime_error("Invalid label image");
        w = CGImageGetWidth(image);
        h = CGImageGetHeight(image);
        validate();
        Bytes buf(w * h * 4);
        auto space = CGColorSpaceCreateWithName(kCGColorSpaceSRGB);
        auto ctx = CGBitmapContextCreate(buf.data(), w, h, 8, w * 4, space,
                                         uint32_t(kCGImageAlphaPremultipliedLast) |
                                             uint32_t(kCGBitmapByteOrder32Big));
        CGColorSpaceRelease(space);
        if (!ctx)
            throw std::runtime_error("Image conversion failed");
        CGContextSetBlendMode(ctx, kCGBlendModeCopy);
        CGContextDrawImage(ctx, CGRectMake(0, 0, w, h), image);
        CGContextRelease(ctx);
        for (size_t i = 0; i < buf.size(); i += 4) {
            int a = buf[i + 3];
            if (a > 0 && a != 255)
                for (int j = 0; j < 3; j++)
                    buf[i + j] = std::min(255, (buf[i + j] * 255 + a / 2) / a);
        }
        upload(r, buf);
    }

    Image(SDL_Renderer *r, const Bytes &encoded, Bytes &workspace, bool mask) {
        png_image png{};
        png.version = PNG_IMAGE_VERSION;
        std::unique_ptr<png_image, decltype(&png_image_free)> guard(&png, png_image_free);
        if (!png_image_begin_read_from_memory(&png, encoded.data(), encoded.size()))
            throw std::runtime_error(png.message);
        w = png.width;
        h = png.height;
        validate();
        png.format = PNG_FORMAT_RGBA;
        workspace.resize(PNG_IMAGE_SIZE(png));
        if (!png_image_finish_read(&png, nullptr, workspace.data(), 0, nullptr))
            throw std::runtime_error(png.message);
        if (mask) {
            coverage.resize(w * h);
            for (size_t i = 0; i < coverage.size(); ++i)
                coverage[i] = workspace[4 * i + 3] > 64;
        }
        upload(r, workspace);
    }

    void validate() const {
        if (w < 1 || h < 1 || w > 4096 || h > 4096)
            throw std::runtime_error("Invalid image dimensions");
    }
    void upload(SDL_Renderer *r, const Bytes &buf) {
        texture.reset(SDL_CreateTexture(r, SDL_PIXELFORMAT_RGBA32, SDL_TEXTUREACCESS_STATIC, w, h));
        if (!texture || SDL_UpdateTexture(texture.get(), nullptr, buf.data(), w * 4) < 0)
            throw std::runtime_error(SDL_GetError());
        SDL_SetTextureScaleMode(texture.get(), SDL_ScaleModeLinear);
    }
    void draw(SDL_Renderer *r, SDL_FRect dst, SDL_Color c = {255, 255, 255, 255},
              const SDL_Rect *src = nullptr, SDL_BlendMode blend = SDL_BLENDMODE_BLEND) const {
        auto t = texture.get();
        SDL_SetTextureBlendMode(t, blend);
        SDL_SetTextureColorMod(t, c.r, c.g, c.b);
        SDL_SetTextureAlphaMod(t, c.a);
        if (SDL_RenderCopyF(r, t, src, &dst) < 0)
            throw std::runtime_error(SDL_GetError());
    }
};
class Package {
    Bytes workspace;
    std::filesystem::path root;
    std::map<std::string, std::string> manifest;
    Bytes read(const std::string &file) {
        if (file.starts_with('/') || file.find("..") != std::string::npos)
            throw std::runtime_error("Invalid Gloamvault resource path");
        auto path = root / file;
        std::clog << "resource " << file << "\n";
        std::ifstream f(path, std::ios::binary | std::ios::ate);
        auto length = f.tellg();
        if (!f || length < 1 || length > 64 * 1024 * 1024)
            throw std::runtime_error("Missing or invalid Gloamvault resource: " + file);
        Bytes bytes(length);
        if (!f.seekg(0).read((char *)bytes.data(), length))
            throw std::runtime_error("Cannot read Gloamvault resource: " + file);
        return bytes;
    }
    Bytes checked(const std::string &name) {
        if (!manifest.contains(name))
            throw std::runtime_error("Unlisted Gloamvault resource: " + name);
        auto bytes = read(name);
        unsigned char hash[CC_SHA256_DIGEST_LENGTH];
        CC_SHA256(bytes.data(), CC_LONG(bytes.size()), hash);
        std::ostringstream hex;
        for (unsigned char b : hash)
            hex << std::setfill('0') << std::setw(2) << std::hex << int(b);
        if (hex.str() != manifest.at(name))
            throw std::runtime_error("Damaged Gloamvault resource: " + name);
        return bytes;
    }

  public:
    SDL_Renderer *r;
    void finishLoading() { Bytes{}.swap(workspace); }
    Package(SDL_Renderer *r) : root(NSBundle.mainBundle.resourcePath.fileSystemRepresentation), r(r) {
        root /= "Vault";
        auto bytes = read("inventory.txt");
        std::istringstream in(std::string(bytes.begin(), bytes.end()));
        std::string name, hash;
        while (in >> hash >> name)
            if (hash.size() != 64 || !manifest.emplace(name, hash).second)
                throw std::runtime_error("Invalid Gloamvault inventory");
    }
    std::istringstream open(const std::string &name) {
        auto b = checked(name);
        return std::istringstream(std::string(b.begin(), b.end()));
    }
    Image image(const std::string &name) {
        const bool mask = name.starts_with("enemy/") || name == "gate.png" || name == "front.png" ||
                          name == "west.png" || name == "east.png" || name == "edge.png";
        return Image(r, checked(name), workspace, mask);
    }
};
struct Frame {
    int page;
    SDL_Rect rect;
    V pivot, lamp, grip, tip;
};
struct Clip {
    double duration;
    std::vector<double> phases;
    std::array<std::vector<Frame>, 8> views;
};
struct Atlas {
    std::vector<Image> pages;
    double pixels;
    std::array<double, 8> stride;
    std::map<std::string, Clip> clips;
    size_t bytes = 0;
    Atlas(Package &pkg, std::string dir) {
        dir += "/";
        auto in = pkg.open(dir + "atlas.txt");
        int n;
        if (!(in >> n >> pixels) || n < 1 || n > 10 || !(pixels > 0))
            throw std::runtime_error("Invalid atlas " + dir);
        for (int i = 0; i < n; i++) {
            std::string name;
            int w, h;
            in >> name >> w >> h;
            auto &image = pages.emplace_back(pkg.image(dir + name));
            if (image.w != w || image.h != h)
                throw std::runtime_error("Atlas size mismatch");
            bytes += w * h * 4;
        }
        for (auto &v : stride)
            if (!(in >> v) || v <= 0)
                throw std::runtime_error("Invalid stride");
        for (int i = 0; i < 6; i++) {
            std::string name;
            double duration;
            if (!(in >> name >> duration >> n) || n < 1 || n > 64 || duration <= 0)
                throw std::runtime_error("Invalid clip");
            auto &clip = clips[name];
            clip.duration = duration;
            clip.phases.resize(n);
            for (auto &v : clip.phases)
                in >> v;
            for (auto &view : clip.views)
                for (int j = 0; j < n; j++) {
                    auto &f = view.emplace_back();
                    auto &t = f.rect;
                    if (!(in >> f.page >> t.x >> t.y >> t.w >> t.h >> f.pivot.x >> f.pivot.z >> f.lamp.x >>
                          f.lamp.z >> f.grip.x >> f.grip.z >> f.tip.x >> f.tip.z) ||
                        f.page < 0 || f.page >= int(pages.size()) || t.x < 0 || t.y < 0 || t.w <= 0 ||
                        t.h <= 0 || t.x > pages[f.page].w - t.w || t.y > pages[f.page].h - t.h)
                        throw std::runtime_error("Invalid frame");
                }
        }
    }
};
struct Pose {
    V last;
    double walk = 0;
    int side = 0;
    const Frame *frame = nullptr;
    void select(const Atlas &a, const Body &b, const Vigil &m, bool enemy) {
        V delta = b.pos - last;
        double yaw = b.phase == "dodge" ? m.evade.yaw() : b.yaw;
        if (b.phase == "walk" && delta.len() > .000001)
            yaw = delta.yaw();
        side = direction(yaw);
        if (frame && b.phase == "walk")
            walk += (project(b.pos) - project(last)).len() / (a.stride[side] * 120 / a.pixels);
        last = b.pos;
        std::string action = b.phase;
        double t = b.time, f = 0;
        if (!b.hp) {
            action = "fall";
            f = b.phase == "dead" ? 1 : t / (enemy ? 1.35 : 1.25);
        } else if (action == "walk")
            f = fmod(walk, 1);
        else if (action == "idle")
            f = fmod(m.time / a.clips.at("idle").duration, 1);
        else if (action == "dodge")
            f = t / .42;
        else if (action == "block") {
            action = "hurt";
            f = .7;
        } else if (action == "hurt")
            f = t / (enemy ? .24 : .28);
        else if (!enemy)
            f = t <= .31 ? t : .31 + .69 * (t - .31) / .41;
        else {
            if (action == "windup")
                f = .31 * t / .72;
            else if (action == "strike")
                f = t <= .10 ? .31 * (.62 + t) / .72 : .31 + .19 * (t - .10) / .12;
            else
                f = .5 + .5 * t / .72;
            action = "strike";
        }
        auto &clip = a.clips.at(action);
        auto phase = std::min_element(clip.phases.begin(), clip.phases.end(),
                                      [f](double x, double y) { return abs(x - f) < abs(y - f); });
        frame = &clip.views[side][phase - clip.phases.begin()];
    }
};
} // namespace gv
