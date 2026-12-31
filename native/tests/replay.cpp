#include "vigil.hpp"
#include <iostream>
using namespace gv;
int main(int argc, char **argv) {
    if (argc < 3)
        return 2;
    std::ifstream geom(argv[1]);
    Court c(geom);
    for (int i = 2; i < argc; i++) {
        std::ifstream trace(argv[i]);
        Vigil m;
        m.combat.dice = devilution::DiabloGenerator(35177);
        int n = 0;
        Input in;
        Body h{}, e{};
        bool won, lost, lit, wide;
        std::string events;
        while (trace >> in.move.x >> in.move.z >> in.attack >> in.dodge >> in.use >> in.light >> h.pos.x >>
               h.pos.z >> h.hp >> h.phase >> e.pos.x >> e.pos.z >> e.hp >> e.phase >> won >> lost >> lit >>
               wide >> events) {
            m.step(c, in);
            if ((m.h.pos - h.pos).len() > 1e-8 || (m.e.pos - e.pos).len() > 1e-8 || h.hp != m.h.hp ||
                e.hp != m.e.hp || h.phase != m.h.phase || e.phase != m.e.phase || m.won != won ||
                m.lost != lost || m.lit != lit || m.wide != wide ||
                events != (m.events.empty() ? "-" : m.events)) {
                std::cerr << argv[i] << " mismatch tick " << n << " " << m.events << " expected " << events
                          << " positions " << m.h.pos.x << " " << m.h.pos.z << " " << m.e.pos.x << " "
                          << m.e.pos.z << "\n";
                return 1;
            }
            n++;
        }
        if (!n || !trace.eof())
            return 2;
        std::cout << argv[i] << " matched " << n << " ticks\n";
    }
}
