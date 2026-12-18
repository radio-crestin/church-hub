// The C interface the Rust engine calls (src/fx/airwindows.rs): create one of the vendored
// Airwindows effects by name, set its sample rate and parameters, process stereo float audio.
// Creating allocates (the effects' constructors do), so it happens off the audio thread;
// processing doesn't.

#include "airwin_consolidated_base.h"
#include <cstring>
#include <memory>

#define AIRWINDOWS_EFFECTS(X) \
    X(Air4) X(Baxandall2) X(ButterComp2) X(Channel9) X(DeBess) X(Doublelay) X(Galactic3) \
    X(kPlateD) X(Point) X(Pressure5) X(ToTape8) X(Tube2) X(Verbity2)

#define DECLARE_FACTORY(name) namespace airwinconsolidated::name { AudioEffect *createEffectInstance(audioMasterCallback); }
AIRWINDOWS_EFFECTS(DECLARE_FACTORY)

extern "C" {

AudioEffect *airwindows_create(const char *name) {
#define CREATE(effect) if (std::strcmp(name, #effect) == 0) return airwinconsolidated::effect::createEffectInstance(0);
    AIRWINDOWS_EFFECTS(CREATE)
    return nullptr;
}

void airwindows_destroy(AudioEffect *effect) { delete effect; }

void airwindows_set_sample_rate(AudioEffect *effect, float rate) { effect->setSampleRate(rate); }

void airwindows_set_parameter(AudioEffect *effect, int index, float value) { effect->setParameter(index, value); }

float airwindows_get_parameter(AudioEffect *effect, int index) { return effect->getParameter(index); }

void airwindows_process(AudioEffect *effect, float **inputs, float **outputs, int frames) {
    effect->processReplacing(inputs, outputs, frames);
}

}
