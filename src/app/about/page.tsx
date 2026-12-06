import type { Metadata } from "next";
import { getSite } from "@/lib/content";

export const metadata: Metadata = { title: "About us" };

export default function AboutPage() {
  const { about } = getSite();

  return (
    <>
      <section className="section story story--about">
        <div className="container story__grid">
          <div className="story__text">
            <p className="eyebrow">{about.storyLabel}</p>
            <h2>{about.storyHeading}</h2>
            {about.storyBody.split(/\n\s*\n/).map((para, i) => (
              <p key={i}>{para}</p>
            ))}
          </div>
          <div className="story__frame">
            <img src={about.storyImage} alt="" />
          </div>
        </div>
      </section>

      <section className="about-quote">
        <div className="container">
          {about.quote.map((line, i) => (
            <p key={i}>“{line}”</p>
          ))}
        </div>
      </section>

      <section className="about-intro">
        <div className="container about-intro__grid">
          <div>
            <p className="eyebrow">{about.aboutLabel}</p>
            <h2>{about.aboutHeading}</h2>
          </div>
          <p>{about.aboutBody}</p>
        </div>
      </section>

      <section className="about-do">
        <div className="container">
          <p className="eyebrow">{about.whatWeDoLabel}</p>
          <div className="about-do__grid">
            {about.whatWeDo.map((item, i) => (
              <div className="about-do__item" key={item.title}>
                <p className="about-do__num">{String(i + 1).padStart(2, "0")}</p>
                <h3>{item.title}</h3>
                <p>{item.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
