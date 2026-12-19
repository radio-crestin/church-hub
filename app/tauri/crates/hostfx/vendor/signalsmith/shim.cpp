// The C interface the engine calls for the vendored Signalsmith effects (src/fx/signalsmith.rs).
// Ours (this app's licence); the effects and DSP are Signalsmith Audio's, MIT (LICENSE-*.txt).
//
// - Any Signalsmith Basics effect, generically: its parameters are read from its own `state()`
//   description (name, help, range, unit and display mapping), so nothing about them is copied here.
// - "true-peak limiter": the Basics limiter run at 4x the sample rate between two of the DSP library's
//   2x FIR oversamplers, so it limits the peaks between samples as BS.1770 measures them.
// - "eq": the DSP library's biquads (Vicanek's matched design for peaks and shelves), arranged as a
//   high-pass, a low shelf, three peaks and a high shelf.

#include "signalsmith-basics/dynamics.h"
#include "signalsmith-basics/limiter.h"
#include "signalsmith-basics/reverb.h"
#include "signalsmith-dsp/filters.h"
#include "signalsmith-dsp/rates.h"

#include <algorithm>
#include <cmath>
#include <cstring>
#include <memory>
#include <string>
#include <vector>

namespace {

using RangeParam = stfx::LibraryParam<double>;
using SteppedParam = stfx::LibraryParam<int>;

struct ParamDesc {
	std::string id, name, help, unit, labels;
	double low = 0, def = 0, high = 1;
	int steps = 0;
	bool unitDone = false;
	double (*toValue)(double) = nullptr;
	double (*toDisplay)(double) = nullptr;
	RangeParam *range = nullptr;
	SteppedParam *stepped = nullptr;
};

// Walks an effect's `state()` and records each parameter.
struct Describe {
	std::vector<std::string> path;
	std::vector<ParamDesc> params;

	std::string key(const char *k) {
		std::string out;
		for (auto &p : path) out += p + ".";
		return out + k;
	}

	struct RangeBuilder {
		ParamDesc *d;
		RangeBuilder &info(const char *name, const char *help) { d->name = name; d->help = help; return *this; }
		RangeBuilder &range(double low, double high) { d->low = low; d->high = high; return *this; }
		RangeBuilder &range(double low, double, double high) { d->low = low; d->high = high; return *this; }
		template<class A, class B>
		RangeBuilder &range(double low, double high, A &&, B &&) { d->low = low; d->high = high; return *this; }
		// The first unit registered is the one shown; its mapping (if any) turns values into what is shown.
		template<class... Rest>
		void mapping(int, double (*toValue)(double), double (*toDisplay)(double), Rest...) { d->toValue = toValue; d->toDisplay = toDisplay; }
		template<class... Rest>
		void mapping(Rest...) {}
		template<class... Args>
		RangeBuilder &unit(const char *suffix, Args... args) {
			if (!d->unitDone) {
				d->unit = suffix;
				mapping(args...);
				d->unitDone = true;
			}
			return *this;
		}
		RangeBuilder &exact(double, const char *) { return *this; }
	};

	struct SteppedBuilder {
		ParamDesc *d;
		SteppedBuilder &info(const char *name, const char *help) { d->name = name; d->help = help; return *this; }
		SteppedBuilder &range(int low, int high) { d->low = low; d->high = high; d->steps = high - low; return *this; }
		template<class... Labels>
		SteppedBuilder &label(int start, Labels... labels) {
			const char *list[] = {labels...};
			d->labels.clear();
			for (auto l : list) d->labels += std::string(d->labels.empty() ? "" : "|") + l;
			d->low = start;
			d->high = start + int(sizeof...(labels)) - 1;
			d->steps = int(sizeof...(labels)) - 1;
			return *this;
		}
	};

	RangeBuilder range(const char *k, RangeParam &param, const char * = nullptr) {
		params.push_back({});
		auto &d = params.back();
		d.id = key(k);
		d.name = k;
		d.range = &param;
		d.def = double(param);
		return {&d};
	}
	SteppedBuilder stepped(const char *k, SteppedParam &param, const char * = nullptr) {
		params.push_back({});
		auto &d = params.back();
		d.id = key(k);
		d.name = k;
		d.stepped = &param;
		d.def = double(int(param));
		return {&d};
	}
	template<class... Args> void info(Args...) {}
	int version(int v) { return v; }
	bool extra() { return false; }
	template<class V> void extra(const char *, V &&) {}
	void invalidate(const char *) {}
	template<class T> bool changed(const char *, T &) { return false; }
	void operator()(const char *, bool) {}
	void operator()(const char *, int) {}
	void operator()(const char *, long) {}
	void operator()(const char *, double) {}
	void operator()(const char *, float) {}
	void operator()(const char *, std::string &) {}
	template<class Item>
	void operator()(const char *label, std::vector<Item> &items) {
		for (auto &item : items) (*this)(label, item);
	}
	template<class Object>
	void operator()(const char *label, Object &object) {
		path.push_back(label);
		object.state(*this);
		path.pop_back();
	}

	// Ranges, defaults and steps in what is shown (dB rather than a gain, a ratio rather than its inverse).
	void finish() {
		for (auto &d : params) {
			if (d.toDisplay) {
				d.low = d.toDisplay(d.low);
				d.high = d.toDisplay(d.high);
				d.def = d.toDisplay(d.def);
			}
			for (double *v : {&d.low, &d.high, &d.def}) {
				if (!std::isfinite(*v)) *v = std::copysign(100.0, *v);
			}
			if (d.low > d.high) std::swap(d.low, d.high);
		}
	}
};

struct Effect {
	std::vector<ParamDesc> params;
	std::vector<std::vector<float>> scratch;
	std::vector<float *> scratchPointers;
	int channels = 0;
	virtual ~Effect() = default;
	// `keys`: channels of a key input (a sidechain) after the main ones, for effects that take one.
	virtual bool configure(double sampleRate, int maxBlock, int channels, int keys) = 0;
	virtual void reset() = 0;
	// `in` and `out` may be the same buffers.
	virtual void process(float **in, float **out, int frames) = 0;
	virtual int latency() = 0;

	void prepareScratch(int maxBlock, int n) {
		channels = n;
		scratch.assign(n, std::vector<float>(maxBlock, 0.0f));
		scratchPointers.resize(n);
		for (int c = 0; c < n; ++c) scratchPointers[c] = scratch[c].data();
	}
	// Basics effects want separate input and output: the input goes to scratch first.
	float **copyIn(float **in, int frames) {
		for (int c = 0; c < channels; ++c) std::memcpy(scratchPointers[c], in[c], sizeof(float) * frames);
		return scratchPointers.data();
	}
	void set(int i, double shown) {
		auto &d = params[i];
		double value = d.toValue ? d.toValue(shown) : shown;
		if (d.range) *d.range = value;
		if (d.stepped) *d.stepped = int(std::lround(value));
	}
	double get(int i) {
		auto &d = params[i];
		double value = d.range ? double(*d.range) : double(int(*d.stepped));
		return d.toDisplay ? d.toDisplay(value) : value;
	}
};

template<class Library>
struct Basic : Effect {
	Library effect;
	// A stereo-only effect (the reverb) on one channel: the channel feeds both sides, and gets their average back.
	bool monoIntoStereo = false;
	std::vector<std::vector<float>> wide;
	std::vector<float *> wideIn, wideOut;

	Basic() {
		Describe describe;
		effect.state(describe);
		describe.finish();
		params = describe.params;
	}
	std::vector<float *> keyed;
	int keys = 0;

	bool configure(double sampleRate, int maxBlock, int n, int keyChannels) override {
		prepareScratch(maxBlock, n);
		monoIntoStereo = false;
		keys = keyChannels;
		keyed.assign(n + keys, nullptr);
		bool ok = keys > 0 ? effect.configure(sampleRate, maxBlock, n, n, keys) : effect.configure(sampleRate, maxBlock, n);
		// (A keyed effect isn't swapped to stereo: its key must match its channels.)
		if (!ok && n == 1 && keys == 0) {
			ok = effect.configure(sampleRate, maxBlock, 2);
			monoIntoStereo = ok;
			wide.assign(4, std::vector<float>(maxBlock, 0.0f));
			wideIn = {wide[0].data(), wide[1].data()};
			wideOut = {wide[2].data(), wide[3].data()};
		}
		effect.reset();
		return ok;
	}
	void reset() override { effect.reset(); }
	void process(float **in, float **out, int frames) override {
		if (monoIntoStereo) {
			std::memcpy(wideIn[0], in[0], sizeof(float) * frames);
			std::memcpy(wideIn[1], in[0], sizeof(float) * frames);
			effect.process(wideIn.data(), wideOut.data(), frames);
			for (int i = 0; i < frames; ++i) out[0][i] = 0.5f * (wideOut[0][i] + wideOut[1][i]);
			return;
		}
		if (keys > 0) {
			// The library reads the key after the main inputs.
			float **main = copyIn(in, frames);
			for (int c = 0; c < channels; ++c) keyed[c] = main[c];
			for (int k = 0; k < keys; ++k) keyed[channels + k] = in[channels + k];
			effect.process(keyed.data(), out, frames);
			return;
		}
		effect.process(copyIn(in, frames), out, frames);
	}
	int latency() override { return int(effect.latencySamples()); }
};

// The Basics limiter at 4x: up 2x, up 2x, limit, down 2x, down 2x.
struct TruePeakLimiter : Effect {
	signalsmith::basics::LimiterFloat limiter{100};
	signalsmith::rates::Oversampler2xFIR<float> first, second;
	std::vector<std::vector<float>> high;
	std::vector<float *> highPointers;
	int measured = 0; // the oversampling filters' share of the latency, at the base rate
	double baseRate = 48000;

	// The lookahead in base-rate samples (the limiter delays by ceil(attack) at its own 4x rate).
	double attackShare() const { return std::ceil(double(limiter.attackMs) * 0.001 * baseRate * 4) / 4; }

	TruePeakLimiter() {
		Describe describe;
		limiter.state(describe);
		describe.finish();
		params = describe.params;
	}
	bool configure(double sampleRate, int maxBlock, int n, int) override {
		prepareScratch(maxBlock, n);
		first.resize(n, maxBlock, 16);
		second.resize(n, maxBlock * 2, 16);
		high.assign(n, std::vector<float>(maxBlock * 4, 0.0f));
		highPointers.resize(n);
		for (int c = 0; c < n; ++c) highPointers[c] = high[c].data();
		baseRate = sampleRate;
		bool ok = limiter.configure(sampleRate * 4, maxBlock * 4, n);
		measure(maxBlock);
		return ok;
	}
	void reset() override {
		limiter.reset();
		first.reset();
		second.reset();
	}
	void run(float **in, float **out, int frames) {
		first.up(in, frames);
		second.up(first, frames * 2);
		for (int c = 0; c < channels; ++c) std::memcpy(highPointers[c], second[c], sizeof(float) * frames * 4);
		limiter.process(highPointers.data(), second, frames * 4);
		second.down(first, frames * 2);
		first.down(out, frames);
	}
	void process(float **in, float **out, int frames) override { run(copyIn(in, frames), out, frames); }
	// The delay through the whole chain, found once with an impulse below the limit; the filters'
	// share is kept, and the attack's follows the setting (`latency`).
	void measure(int maxBlock) {
		reset();
		int total = (int(baseRate * 0.25) / maxBlock + 1) * maxBlock, at = -1;
		float best = 0;
		for (int start = 0; start < total; start += maxBlock) {
			for (int c = 0; c < channels; ++c) {
				std::fill(scratch[c].begin(), scratch[c].end(), 0.0f);
				if (start == 0) scratch[c][0] = 0.01f;
			}
			std::vector<std::vector<float>> out(channels, std::vector<float>(maxBlock));
			std::vector<float *> outPointers(channels);
			for (int c = 0; c < channels; ++c) outPointers[c] = out[c].data();
			run(scratchPointers.data(), outPointers.data(), maxBlock);
			for (int i = 0; i < maxBlock; ++i) {
				if (std::abs(out[0][i]) > best) {
					best = std::abs(out[0][i]);
					at = start + i;
				}
			}
		}
		measured = std::max(at, 0) - int(std::lround(attackShare()));
		reset();
	}
	int latency() override { return measured + int(std::lround(attackShare())); }
};

// High-pass, low shelf, three peaks and a high shelf from the DSP library's biquads.
template<class BaseEffect>
struct EqSTFX : public BaseEffect {
	using typename BaseEffect::Sample;
	using typename BaseEffect::ParamRange;
	using typename BaseEffect::ParamStepped;
	using Filter = signalsmith::filters::BiquadStatic<Sample>;
	static constexpr int bands = 7;

	ParamRange hpfHz{0};
	ParamStepped hpfSlope{1};
	struct Band {
		ParamRange hz, db, q;
		const char *name;
		double low, high;
		template<class Storage>
		void state(Storage &storage) {
			storage.info(name, "");
			storage.version(0);
			storage.range("hz", hz).info("frequency", "centre or corner frequency").range(low, 1000, high).unit("Hz", 0);
			storage.range("db", db).info("gain", "boost or cut").range(-12, 0, 12).unit("dB", 1);
			storage.range("q", q).info("Q", "width: higher is narrower").range(0.1, 1, 10).unit("", 2);
		}
	};
	Band lowShelf{{120}, {0}, {0.7}, "low shelf", 20, 1000};
	Band peaks[3] = {{{250}, {0}, {1}, "peak 1", 20, 20000}, {{1000}, {0}, {1}, "peak 2", 20, 20000}, {{3000}, {0}, {1}, "peak 3", 20, 20000}};
	Band highShelf{{8000}, {0}, {0.7}, "high shelf", 1000, 20000};

	template<class Storage>
	void state(Storage &storage) {
		storage.info("EQ", "High-pass, shelves and three peaks");
		storage.version(0);
		storage.range("hpfHz", hpfHz).info("high-pass", "corner frequency; 0 is off").range(0, 80, 500).unit("Hz", 0);
		storage.stepped("hpfSlope", hpfSlope).info("high-pass slope", "12 or 24 dB per octave").label(1, "12 dB/oct", "24 dB/oct");
		storage("lowShelf", lowShelf);
		storage("peak1", peaks[0]);
		storage("peak2", peaks[1]);
		storage("peak3", peaks[2]);
		storage("highShelf", highShelf);
	}

	template<class Config>
	void configureSTFX(Config &config) {
		sampleRate = config.sampleRate;
		channels = config.outputChannels = config.inputChannels;
		config.auxInputs.resize(0);
		config.auxOutputs.resize(0);
		filters.assign(channels * bands, Filter());
		fresh = true;
	}
	void reset() {
		for (auto &f : filters) f.reset();
	}
	int latencySamples() const { return 0; }

	// New coefficients when a control moved; the old filters' state carries over.
	void design() {
		auto scaled = [&](double hz) { return std::clamp(hz, 10.0, sampleRate * 0.49) / sampleRate; };
		Filter set[bands];
		bool hpf = hpfHz > 0;
		// A band that does nothing is skipped, so a flat EQ is bit-exact.
		active[0] = hpf;
		active[1] = hpf && int(hpfSlope) >= 2;
		active[2] = double(lowShelf.db) != 0;
		for (int p = 0; p < 3; ++p) active[3 + p] = double(peaks[p].db) != 0;
		active[6] = double(highShelf.db) != 0;
		if (hpf) {
			if (int(hpfSlope) >= 2) {
				set[0].highpassQ(scaled(hpfHz), 0.5412);
				set[1].highpassQ(scaled(hpfHz), 1.3066);
			} else {
				set[0].highpassQ(scaled(hpfHz), 0.7071);
				set[1].peakDbQ(scaled(1000), 0, 1);
			}
		} else {
			set[0].peakDbQ(scaled(1000), 0, 1);
			set[1].peakDbQ(scaled(1000), 0, 1);
		}
		set[2].lowShelfDbQ(scaled(lowShelf.hz), lowShelf.db, lowShelf.q);
		for (int p = 0; p < 3; ++p) set[3 + p].peakDbQ(scaled(peaks[p].hz), peaks[p].db, peaks[p].q, signalsmith::filters::BiquadDesign::vicanek);
		set[6].highShelfDbQ(scaled(highShelf.hz), highShelf.db, highShelf.q);
		for (size_t c = 0; c < channels; ++c) {
			for (int b = 0; b < bands; ++b) {
				// Coefficients only: the running state carries over, so a moving control doesn't click.
				filters[c * bands + b].copyFrom(set[b]);
			}
		}
	}

	template <class Io, class Config, class Block>
	void processSTFX(Io &io, Config &, Block &block) {
		double now[] = {hpfHz, double(int(hpfSlope)), lowShelf.hz, lowShelf.db, lowShelf.q, peaks[0].hz, peaks[0].db, peaks[0].q,
			peaks[1].hz, peaks[1].db, peaks[1].q, peaks[2].hz, peaks[2].db, peaks[2].q, highShelf.hz, highShelf.db, highShelf.q};
		if (fresh || !std::equal(std::begin(now), std::end(now), std::begin(last))) {
			std::copy(std::begin(now), std::end(now), std::begin(last));
			design();
			fresh = false;
		}
		for (size_t c = 0; c < channels; ++c) {
			auto *chain = &filters[c * bands];
			for (int i = 0; i < int(block.length); ++i) {
				Sample x = io.input[c][i];
				for (int b = 0; b < bands; ++b) {
					if (active[b]) x = chain[b](x);
				}
				io.output[c][i] = x;
			}
		}
	}

private:
	double sampleRate = 48000;
	size_t channels = 0;
	std::vector<Filter> filters;
	bool active[bands] = {};
	double last[17] = {};
	bool fresh = true;
};

using EqFloat = stfx::LibraryEffect<float, EqSTFX>;

Effect *make(const char *name) {
	std::string n = name;
	if (n == "dynamics") return new Basic<signalsmith::basics::DynamicsFloat>();
	if (n == "limiter") return new Basic<signalsmith::basics::LimiterFloat>();
	if (n == "reverb") return new Basic<signalsmith::basics::ReverbFloat>();
	if (n == "true-peak limiter") return new TruePeakLimiter();
	if (n == "eq") return new Basic<EqFloat>();
	return nullptr;
}

} // namespace

extern "C" {

void *signalsmith_create(const char *name) { return make(name); }
void signalsmith_destroy(void *effect) { delete static_cast<Effect *>(effect); }
int signalsmith_param_count(void *effect) { return int(static_cast<Effect *>(effect)->params.size()); }

// The strings stay valid while the effect lives.
void signalsmith_param_info(void *effect, int i, const char **id, const char **name, const char **help, const char **unit, const char **labels, double *low, double *def, double *high, int *steps) {
	auto &d = static_cast<Effect *>(effect)->params[i];
	*id = d.id.c_str();
	*name = d.name.c_str();
	*help = d.help.c_str();
	*unit = d.unit.c_str();
	*labels = d.labels.c_str();
	*low = d.low;
	*def = d.def;
	*high = d.high;
	*steps = d.steps;
}

void signalsmith_set(void *effect, int i, double shown) { static_cast<Effect *>(effect)->set(i, shown); }
double signalsmith_get(void *effect, int i) { return static_cast<Effect *>(effect)->get(i); }
int signalsmith_configure(void *effect, double sampleRate, int maxBlock, int channels, int keys) {
	return static_cast<Effect *>(effect)->configure(sampleRate, maxBlock, channels, keys) ? 1 : 0;
}
void signalsmith_reset(void *effect) { static_cast<Effect *>(effect)->reset(); }
void signalsmith_process(void *effect, float **in, float **out, int frames) { static_cast<Effect *>(effect)->process(in, out, frames); }
int signalsmith_latency(void *effect) { return static_cast<Effect *>(effect)->latency(); }

}
