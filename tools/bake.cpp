// Offline diffuse transport. Embree handles intersection queries only.
#include <embree4/rtcore.h>
#include <algorithm>
#include <array>
#include <atomic>
#include <cmath>
#include <cstdint>
#include <cstdlib>
#include <fstream>
#include <iostream>
#include <numbers>
#include <stdexcept>
#include <string>
#include <thread>
#include <vector>

struct Vec {
    float x, y, z;
    Vec operator+(Vec v) const { return {x + v.x, y + v.y, z + v.z}; }
    Vec operator*(Vec v) const { return {x * v.x, y * v.y, z * v.z}; }
    Vec operator*(float s) const { return {x * s, y * s, z * s}; }
};

float dot(Vec a, Vec b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
Vec unit(Vec v) { return v * (1.0f / std::sqrt(std::max(dot(v, v), 1e-16f))); }
float luminance(Vec v) { return dot(v, {0.2126f, 0.7152f, 0.0722f}); }
constexpr Vec white{1, 1, 1};
constexpr Vec up{0, 1, 0};
const Vec sun = unit({-0.808f, 0.29f, 0.588f});
constexpr Vec sunRadiance{3.4f, 2.35f, 1.45f}; // irradiance / pi at normal incidence
constexpr float tau = 2.0f * std::numbers::pi_v<float>;

struct Triangle {
    Vec a, b, c, albedo;
};
static_assert(sizeof(Triangle) == 12 * sizeof(float));

struct Emitter {
    Vec position, axis;
    float power;
};
static_assert(sizeof(Emitter) == 7 * sizeof(float));

class Scene {
    RTCDevice device = rtcNewDevice(nullptr);
    RTCScene scene;
    std::vector<Vec> albedo;

    static RTCRay ray(Vec p, Vec d) {
        return {p.x, p.y, p.z, 0.001f, d.x, d.y, d.z, 0, 1e6f, 0xffffffff, 0, 0};
    }

public:
    explicit Scene(const std::vector<Triangle>& triangles) {
        if (!device) throw std::runtime_error("Failed to initialize Embree");
        rtcSetDeviceErrorFunction(device, [](void*, RTCError, const char* message) {
            std::cerr << "Embree: " << message << '\n';
            std::exit(1);
        }, nullptr);
        scene = rtcNewScene(device);
        RTCGeometry mesh = rtcNewGeometry(device, RTC_GEOMETRY_TYPE_TRIANGLE);
        auto* positions = static_cast<Vec*>(rtcSetNewGeometryBuffer(
            mesh, RTC_BUFFER_TYPE_VERTEX, 0, RTC_FORMAT_FLOAT3, sizeof(Vec), triangles.size() * 3));
        auto* indices = static_cast<unsigned*>(rtcSetNewGeometryBuffer(
            mesh, RTC_BUFFER_TYPE_INDEX, 0, RTC_FORMAT_UINT3, 3 * sizeof(unsigned), triangles.size()));
        albedo.reserve(triangles.size());
        for (size_t i = 0; i < triangles.size(); ++i) {
            const Triangle& t = triangles[i];
            positions[3 * i + 0] = t.a;
            positions[3 * i + 1] = t.b;
            positions[3 * i + 2] = t.c;
            albedo.push_back(t.albedo);
        }
        for (size_t i = 0; i < 3 * triangles.size(); ++i) indices[i] = static_cast<unsigned>(i);
        rtcCommitGeometry(mesh);
        rtcAttachGeometry(scene, mesh);
        rtcReleaseGeometry(mesh);
        rtcCommitScene(scene);
    }

    ~Scene() {
        rtcReleaseScene(scene);
        rtcReleaseDevice(device);
    }

    bool occluded(Vec p, Vec d, float distance = 1e6f) const {
        RTCRay shadow = ray(p, d);
        shadow.tfar = distance;
        rtcOccluded1(scene, &shadow);
        return shadow.tfar < 0;
    }

    bool intersect(Vec& p, Vec d, Vec& n, Vec& throughput) const {
        RTCRayHit query{};
        query.ray = ray(p, d);
        query.hit.geomID = RTC_INVALID_GEOMETRY_ID;
        rtcIntersect1(scene, &query);
        if (query.hit.geomID == RTC_INVALID_GEOMETRY_ID) return false;
        n = unit({query.hit.Ng_x, query.hit.Ng_y, query.hit.Ng_z});
        if (dot(n, d) > 0) n = n * -1.0f;
        p = p + d * query.ray.tfar + n * 0.004f;
        throughput = throughput * albedo[query.hit.primID];
        return true;
    }
};

struct Random {
    uint32_t state;
    float next() {
        state = state * 747796405u + 2891336453u;
        uint32_t v = ((state >> ((state >> 28u) + 4u)) ^ state) * 277803737u;
        return ((v ^ (v >> 22u)) >> 8u) * (1.0f / 16777216.0f);
    }
};

Vec direction(float y, float angle) {
    const float r = std::sqrt(std::max(0.0f, 1.0f - y * y));
    return {r * std::cos(angle), y, r * std::sin(angle)};
}

Vec trace(const Scene& scene, Vec p, Vec d, Random& rng, float& solar) {
    Vec result{}, throughput = white;
    for (int bounce = 0; bounce <= 3; ++bounce) {
        Vec n;
        if (!scene.intersect(p, d, n, throughput)) {
            const float y = std::max(0.0f, d.y);
            const Vec sky = Vec{0.69f, 0.68f, 0.66f} * (1 - y) + Vec{0.36f, 0.56f, 0.90f} * y;
            solar += luminance(result);
            return result + throughput * sky;
        }
        if (bounce == 3) break;
        const float cosine = dot(n, sun);
        if (cosine > 0 && !scene.occluded(p, sun)) result = result + throughput * sunRadiance * cosine;
        // Cosine-weighted continuation cancels the Lambertian cosine / pi term.
        const float y = 2.0f * rng.next() - 1.0f;
        d = unit(n + direction(y, tau * rng.next()));
    }
    solar += luminance(result);
    return result;
}

struct Probe {
    Vec color{}, moment{};
    float solar{};
    bool valid = false;
};

Probe evaluate(const Scene& scene, Vec p, int samples, uint32_t seed, bool ground) {
    // Reject probes under a roof or overhang so interior lighting cannot
    // bleed outdoors. The camera walks outdoors only.
    if (scene.occluded(p, up)) return {};
    Random rng{seed};
    const float phase = tau * rng.next();
    const float offset = rng.next();
    Vec sum{}, moment{};
    float solar = 0;
    for (int i = 0; i < samples; ++i) {
        const float t = (i + offset) / samples;
        const Vec d = direction(ground ? std::sqrt(t) : 2 * t - 1, phase + 2.39996323f * i);
        const Vec incident = trace(scene, p, d, rng, solar);
        sum = sum + incident;
        moment = moment + d * luminance(incident);
    }
    // First-order spherical harmonics convolved with the clamped cosine.
    // Store a luminance lobe, preserving RGB in the isotropic component.
    return {sum * (1.0f / samples), moment * (2.0f / std::max(0.0001f, luminance(sum))),
            solar / samples, true};
}

using Texel = std::array<uint8_t, 4>;
Texel pack(Vec v) {
    const auto channel = [](float f) { return uint8_t(255.0f * std::clamp(f, 0.0f, 1.0f) + 0.5f); };
    return {channel(v.x), channel(v.y), channel(v.z), 255};
}

// Denoise only across similarly lit neighbours on the same height plane.
void encode(const std::vector<Probe>& field, int size, Texel* rgb, Texel* lobes, uint8_t* sunlight) {
    for (int z = 0; z < size; ++z) {
        for (int x = 0; x < size; ++x) {
            const int i = x + z * size;
            if (!field[i].valid) continue;
            Vec sum{}, directionSum{};
            float solar = 0, weights = 0;
            for (int dz = -1; dz <= 1; ++dz) {
                for (int dx = -1; dx <= 1; ++dx) {
                    if (x + dx < 0 || x + dx >= size || z + dz < 0 || z + dz >= size) continue;
                    const Probe& other = field[i + dx + dz * size];
                    if (!other.valid) continue;
                    const float delta = luminance(field[i].color) - luminance(other.color);
                    const float spatial = 1.0f / ((dx ? 3 : 1) * (dz ? 3 : 1));
                    const float weight = spatial / (1.0f + delta * delta * 256.0f);
                    sum = sum + other.color * weight;
                    directionSum = directionSum + other.moment * weight;
                    solar += other.solar * weight;
                    weights += weight;
                }
            }
            rgb[i] = pack(sum * (0.8f / weights));
            // Divide by the same interior mask as the radiance at runtime.
            // 6-bit luminance is enough for a smooth correction at dusk.
            const auto sunCode = uint8_t(std::clamp(solar / weights * 64.0f, 0.0f, 63.0f) + 0.5f);
            if (lobes) {
                lobes[i] = pack(white * 0.5f + directionSum * (0.25f / weights));
                lobes[i][3] = sunCode;
            } else {
                sunlight[z * size * 3 + x] = sunCode;
            }
        }
    }
}

struct Grid {
    float x, z, span;
};

void bake(const Scene& scene, Grid grid, int size, float height, int samples,
          Texel* rgb, Texel* lobes, uint8_t* sunlight = nullptr) {
    std::vector<Probe> field(size * size);
    std::atomic<int> row{0};
    const unsigned workers = std::max(1u, std::thread::hardware_concurrency() * 3 / 4);
    std::vector<std::thread> pool;
    for (unsigned t = 0; t < workers; ++t) {
        pool.emplace_back([&] {
            for (int z = row++; z < size; z = row++) {
                for (int x = 0; x < size; ++x) {
                    const Vec p{grid.x + (x + 0.5f) * grid.span / size, height,
                                grid.z + (z + 0.5f) * grid.span / size};
                    const int index = x + size * z;
                    field[index] = evaluate(scene, p, samples, index, lobes == nullptr);
                }
            }
        });
    }
    for (auto& worker : pool) worker.join();
    encode(field, size, rgb, lobes, sunlight);
    std::cout << size << " x " << size << " at " << height << " m, " << samples << " paths/texel\n"
              << std::flush;
}

// Irradiance on the pavement from suspended lamps and approximate luminous
// shop windows. Each term uses finite-distance visibility and cosine falloff.
void night(const Scene& scene, const std::vector<Emitter>& lights, Grid grid,
           int w, int h, int stride, uint8_t* dst) {
    std::vector<float> radiance(w * h);
    const float dx = grid.span / w, dz = grid.span / h;
    for (const auto& light : lights) {
        const Vec p = light.position;
        const float reach = p.y * 3.15f;
        const int x0 = std::max(0, int((p.x - grid.x - reach) / dx));
        const int x1 = std::min(w - 1, int((p.x - grid.x + reach) / dx));
        const int z0 = std::max(0, int((p.z - grid.z - reach) / dz));
        const int z1 = std::min(h - 1, int((p.z - grid.z + reach) / dz));
        for (int z = z0; z <= z1; ++z) {
            for (int x = x0; x <= x1; ++x) {
                const Vec delta{grid.x + (x + 0.5f) * dx - p.x, 0.15f - p.y,
                                grid.z + (z + 0.5f) * dz - p.z};
                const float falloff = 1 - (delta.x * delta.x + delta.z * delta.z) / (reach * reach);
                const float cosine = dot(light.axis, delta);
                if (falloff <= 0 || cosine <= 0 || scene.occluded(p, delta, 0.999f)) continue;
                const float r2 = dot(delta, delta);
                const float energy = light.power * cosine * -delta.y / (r2 * r2);
                radiance[x + w * z] += energy * falloff * falloff;
            }
        }
    }
    for (int z = 0; z < h; ++z) {
        for (int x = 0; x < w; ++x) {
            const float e = std::min(1.5f, radiance[x + w * z]);
            dst[x + z * stride] = uint8_t(std::sqrt(e) * 40 + 0.5f);
        }
    }
}

// Centimetre-scale occlusion in the landmark's layered brick, balconies and
// fire stairs would disappear between texels of the street-level lightmap.
// Pack ambient visibility and local lamp irradiance into two bytes per vertex.
void contacts(const Scene& scene, const std::vector<Emitter>& emitters, const char* path, const char* destination) {
    struct Vertex {Vec point, normal;};
    std::ifstream input(path, std::ios::binary | std::ios::ate);
    const auto length = input.tellg();
    if (length <= 0 || length % sizeof(Vertex)) throw std::runtime_error("Invalid vertex file");
    std::vector<Vertex> vertices(length / sizeof(Vertex));
    input.seekg(0);
    if (!input.read(reinterpret_cast<char*>(vertices.data()), length)) throw std::runtime_error("Missing vertices");
    std::vector<Emitter> lights;
    for (const auto& e : emitters) {
        if (std::abs(e.position.x + 80) < 165 && std::abs(e.position.z - 60) < 135) lights.push_back(e);
    }
    std::vector<uint8_t> data(vertices.size() * 2);
    constexpr int samples = 80;
    std::array<Vec,samples> rays{};
    for (int i = 0; i < samples; ++i) rays[i] = direction((2*i+1.0f)/samples-1, 2.39996323f*i);
    std::atomic<size_t> next{0};
    std::vector<std::thread> pool;
    const unsigned workers = std::max(1u, std::thread::hardware_concurrency() * 3 / 4);
    for (unsigned t=0;t<workers;++t) pool.emplace_back([&] {
        constexpr size_t batch=256;
        for (size_t begin=next.fetch_add(batch); begin<vertices.size(); begin=next.fetch_add(batch)) {
            for (size_t i=begin;i<std::min(vertices.size(),begin+batch);i++) {
                const Vec n=vertices[i].normal;
                const Vec p=vertices[i].point+n*.014f;
                float access=0,energy=0;
                for (int j=0;j<samples;j++) {
                    const Vec ray=unit(n+rays[j]);
                    if (!scene.occluded(p,ray,j%2 ? .45f : 2.3f)) access+=1;
                }
                if (p.y<16) for (const auto& light : lights) {
                    const Vec delta=light.position+p*-1.f;
                    const float r2=dot(delta,delta);
                    if (r2>225) continue;
                    const float cosine=dot(delta,n);
                    const float beam=-dot(delta,light.axis);
                    if (cosine<=0 || beam<=0 || scene.occluded(p,delta,.992f)) continue;
                    energy+=light.power*cosine*beam/((r2+1)*(r2+1));
                }
                data[2*i]=uint8_t(255.f*(.27f+.73f*access/samples)+.5f);
                data[2*i+1]=uint8_t(255.f*std::sqrt(std::min(1.f,energy))+.5f);
            }
        }
    });
    for(auto& thread:pool)thread.join();
    std::ofstream out(destination,std::ios::binary);
    out.write(reinterpret_cast<const char*>(data.data()),data.size());
    if (!out.flush())throw std::runtime_error("Contact lighting write failed");
}

int main(int argc, char** argv) try {
    if (argc != 14) throw std::runtime_error("Use node tools/bake.mjs");
    std::ifstream input(argv[1], std::ios::binary | std::ios::ate);
    const auto length = input.tellg();
    if (length <= 0 || length % sizeof(Triangle) != 0) throw std::runtime_error("Invalid geometry file");
    std::vector<Triangle> triangles(length / sizeof(Triangle));
    input.seekg(0);
    if (!input.read(reinterpret_cast<char*>(triangles.data()), length)) throw std::runtime_error("Read failed");
    Scene scene(triangles);
    std::ifstream lights(argv[11], std::ios::binary | std::ios::ate);
    const auto bytes = lights.tellg();
    if (bytes <= 0 || bytes % sizeof(Emitter) != 0) throw std::runtime_error("Invalid light data");
    std::vector<Emitter> emitters(bytes / sizeof(Emitter));
    lights.seekg(0);
    if (!lights.read(reinterpret_cast<char*>(emitters.data()), bytes)) throw std::runtime_error("Light read failed");
    contacts(scene,emitters,argv[12],argv[13]);
    const int size = std::stoi(argv[3]);
    const int layers = std::stoi(argv[4]);
    if (size < 1 || size > 256 || layers != 8) throw std::runtime_error("Invalid probe dimensions");
    const int slice = size * size;
    const int streetSize = size * 3;
    const int volumeSize = slice * layers * 4;
    std::vector<Texel> data(volumeSize + streetSize * streetSize * 2);
    // R8 atlas. Left 2/3: city night map. Right 1/3: city sun, detail sun, detail night.
    const int stride = streetSize * 3;
    std::vector<uint8_t> auxiliary(stride * stride);
    uint8_t* right = auxiliary.data() + streetSize * 2;
    for (int cascade = 0; cascade < 2; ++cascade) {
        const int first = 5 + cascade * 3;
        Grid grid{std::stof(argv[first]), std::stof(argv[first + 1]), std::stof(argv[first + 2])};
        for (int y = 0; y < layers; ++y) {
            const float height = float(3 * (1 << y) - 2);
            Texel* rgb = data.data() + slice * (cascade * layers * 2 + y);
            bake(scene, grid, size, height, cascade ? 128 : 96, rgb, rgb + slice * layers);
        }
        Texel* street = data.data() + volumeSize + cascade * streetSize * streetSize;
        bake(scene, grid, streetSize, 0.07f, cascade ? 96 : 64, street, nullptr,
             right + cascade * streetSize * stride);
        if (cascade) night(scene, emitters, grid, streetSize, streetSize, stride, right + 2 * streetSize * stride);
        else night(scene, emitters, grid, streetSize * 2, stride, stride, auxiliary.data());
    }
    std::ofstream output(argv[2], std::ios::binary);
    output.write(reinterpret_cast<const char*>(data.data()), data.size() * sizeof(Texel));
    output.write(reinterpret_cast<const char*>(auxiliary.data()), auxiliary.size());
    if (!output.flush()) throw std::runtime_error("Write failed");
    return 0;
} catch (const std::exception& error) {
    std::cerr << error.what() << '\n';
    return 1;
}
