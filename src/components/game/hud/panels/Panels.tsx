"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { usePortfolio } from "@/components/PortfolioProvider";
import { useResumeDownload } from "@/components/resume/ResumeDownloadButton";
import { sound } from "@/components/game/audio/sound";
import { gameCopy } from "@/components/game/config/gameCopy";
import { keyMetrics, languageBreakdown, currentRole, skillUsage, topTags, totalStars } from "@/components/game/level/derive";
import { MAX_BOOTHS, SECTION_IDS } from "@/components/game/level/level";
import { buildTrivia, TRIVIA_REWARD } from "@/components/game/level/trivia";
import { fx, resetRuntime } from "@/components/game/state/runtime";
import { masteryFor, resetGame, useGame } from "@/components/game/state/store";
import { classicHref, rememberQuality, rememberView } from "@/components/game/viewPreference";
import { BoltIcon, CheckIcon, ExternalIcon, PageIcon, PlayIcon } from "@/components/game/hud/icons";

function Chips({ items, tone = "cyan" }: { items: readonly string[]; tone?: "cyan" | "violet" }) {
    if (items.length === 0) return null;
    return (
        <ul className="chips" data-tone={tone}>
            {items.map((item) => (
                <li key={item}>{item}</li>
            ))}
        </ul>
    );
}

function ExternalLink({ href, children, primary = false }: { href: string; children: React.ReactNode; primary?: boolean }) {
    const external = href.startsWith("https:");
    return (
        <a href={href} className={primary ? "action action-primary" : "action"} {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
            {children}
            {external && <ExternalIcon className="size-4" />}
            {external && <span className="sr-only"> (opens in a new tab)</span>}
        </a>
    );
}

export function BriefingPanel() {
    const quality = useGame((s) => s.quality);
    const setQuality = useGame((s) => s.setQuality);
    const soundOn = useGame((s) => s.sound);
    const setSound = useGame((s) => s.setSound);
    return (
        <div className="panel-stack">
            <p className="lead">
                Walk {gameCopy.botName} down the corridor. Every lit display is a stop: get close and inspect it to open the details. The portal at the end is how you get in touch.
            </p>
            <section>
                <h3 className="panel-heading">Objectives</h3>
                <ul className="checklist">
                    <li>Visit all five sections: About, Experience, Tech Stack, Projects, Contact</li>
                    <li>Collect bolts along the way; the ones by each rack fill its skill mastery</li>
                    <li>Beat the trivia cabinet for bonus bolts</li>
                    <li>Reach the portal</li>
                </ul>
            </section>
            <section>
                <h3 className="panel-heading">Controls</h3>
                <table className="controls-table">
                    <thead>
                        <tr>
                            <th scope="col">Action</th>
                            <th scope="col">Keyboard</th>
                            <th scope="col">Touch / gamepad</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr><td>Move</td><td><kbd>W A S D</kbd> or arrows</td><td>Left stick</td></tr>
                        <tr><td>Jump · hold to hover</td><td><kbd>Space</kbd></td><td>Jump · A</td></tr>
                        <tr><td>Boost</td><td><kbd>Shift</kbd></td><td>Hold Boost · RB</td></tr>
                        <tr><td>Inspect</td><td><kbd>E</kbd> or <kbd>Enter</kbd></td><td>Tap prompt · X</td></tr>
                        <tr><td>Close</td><td><kbd>Esc</kbd> or <kbd>E</kbd></td><td>Close button · B</td></tr>
                        <tr><td>Jump to a section</td><td colSpan={2}>Select it in the progress bar</td></tr>
                        <tr><td>Sound · help</td><td><kbd>M</kbd> · <kbd>H</kbd></td><td>Top-left buttons</td></tr>
                    </tbody>
                </table>
            </section>
            <section>
                <h3 className="panel-heading">Settings</h3>
                <div className="settings-row">
                    <span>Graphics</span>
                    <div className="segmented" role="group" aria-label="Graphics quality">
                        {(["high", "low"] as const).map((value) => (
                            <button key={value} type="button" aria-pressed={quality === value} onClick={() => {
                                setQuality(value);
                                rememberQuality(value);
                            }}>
                                {value === "high" ? "High" : "Battery saver"}
                            </button>
                        ))}
                    </div>
                </div>
                <div className="settings-row">
                    <span>Sound</span>
                    <div className="segmented" role="group" aria-label="Sound">
                        {[true, false].map((value) => (
                            <button key={String(value)} type="button" aria-pressed={soundOn === value} onClick={() => setSound(value)}>
                                {value ? "On" : "Off"}
                            </button>
                        ))}
                    </div>
                </div>
            </section>
            <p className="muted">
                Prefer to read? <a href={classicHref} onClick={() => rememberView("classic")}>The classic portfolio</a> has the same content on one page.
            </p>
        </div>
    );
}

export function AboutPanel() {
    const { content } = usePortfolio();
    const { profile } = content;
    const education = content.education[0];
    return (
        <div className="panel-stack">
            <div className="identity">
                <p className="identity-name">{profile.name} <span>{gameCopy.handle}</span></p>
                <p className="identity-role">{gameCopy.headline} · {profile.title}</p>
                <p className="identity-meta">
                    {[profile.location, profile.availability, currentRole(content)].filter(Boolean).join(" · ")}
                </p>
            </div>
            <Chips items={gameCopy.identityTags} />
            {content.bio.map((paragraph) => (
                <p key={paragraph.id} className={paragraph.highlighted ? "callout" : undefined}>{paragraph.text}</p>
            ))}
            {education && (
                <section>
                    <h3 className="panel-heading">Education</h3>
                    <p><strong>{education.degree}</strong></p>
                    <p className="muted">{education.institution}{education.period ? ` · ${education.period}` : ""}</p>
                    {education.details && <p>{education.details}</p>}
                </section>
            )}
        </div>
    );
}

export function TimelinePanel() {
    const { content } = usePortfolio();
    return (
        <ol className="timeline">
            {content.experience.map((item, i) => (
                <li key={item.id} data-current={i === 0 || undefined}>
                    <p className="timeline-period">{item.period}{i === 0 && <span className="badge">Latest</span>}</p>
                    <h3 className="timeline-role">{item.role}</h3>
                    <p className="timeline-company">@ {item.company}</p>
                    <p>{item.description}</p>
                    <Chips items={item.tags} tone="violet" />
                </li>
            ))}
            {content.experience.length === 0 && <li>No experience published yet.</li>}
        </ol>
    );
}

export function MetricsPanel() {
    const { content } = usePortfolio();
    const metrics = useMemo(() => keyMetrics(content), [content]);
    return (
        <div className="panel-stack">
            <dl className="metrics">
                {metrics.map((metric) => (
                    <div key={metric.label}>
                        <dt>{metric.label}</dt>
                        <dd>{metric.value}</dd>
                    </div>
                ))}
            </dl>
            {content.achievements.length > 0 && (
                <section>
                    <h3 className="panel-heading">Trophy case</h3>
                    <ul className="checklist" data-trophy>
                        {content.achievements.map((achievement) => (
                            <li key={achievement.id}>
                                <strong>{achievement.title}</strong>
                                {achievement.details && <span className="muted"> — {achievement.details}</span>}
                            </li>
                        ))}
                    </ul>
                </section>
            )}
        </div>
    );
}

export function RackPanel({ groupId }: { groupId: string }) {
    const { content } = usePortfolio();
    const level = useGame((s) => s.level);
    const collected = useGame((s) => s.collected);
    const group = content.skillGroups.find((g) => g.id === groupId);
    if (!group) return <p>This rack has been decommissioned.</p>;
    const { got, total } = masteryFor(level, collected, group.id);
    const usedAt = skillUsage(group, content.experience);
    return (
        <div className="panel-stack">
            <Chips items={group.skills} />
            <section>
                <h3 className="panel-heading">Mastery</h3>
                <div className="meter" role="meter" aria-valuemin={0} aria-valuemax={total} aria-valuenow={got} aria-label={`${group.name} bolts collected`}>
                    <span style={{ transform: `scaleX(${total ? got / total : 0})` }} />
                </div>
                <p className="muted">
                    {got === total && total > 0 ? "Rack fully powered. Nice." : `${got} of ${total} bolts in front of this rack collected.`}
                </p>
            </section>
            {usedAt.length > 0 && (
                <section>
                    <h3 className="panel-heading">Used in production at</h3>
                    <p>{usedAt.join(" · ")}</p>
                </section>
            )}
        </div>
    );
}

export function SkillTreePanel() {
    const { content } = usePortfolio();
    return (
        <div className="panel-stack">
            <p className="lead">Core specialisation: {gameCopy.headline}.</p>
            <ul className="tree">
                {gameCopy.specializations.map((item) => (
                    <li key={item.name}>
                        <h3>{item.name}</h3>
                        <p>{item.detail}</p>
                    </li>
                ))}
            </ul>
            <section>
                <h3 className="panel-heading">Full stack, by rack</h3>
                <dl className="stack-list">
                    {content.skillGroups.map((group) => (
                        <div key={group.id}>
                            <dt>{group.name}</dt>
                            <dd>{group.skills.join(", ")}</dd>
                        </div>
                    ))}
                </dl>
            </section>
        </div>
    );
}

export function TriviaPanel() {
    const { content } = usePortfolio();
    const questions = useMemo(() => buildTrivia(content), [content]);
    const answers = useGame((s) => s.triviaAnswers);
    const answerTrivia = useGame((s) => s.answerTrivia);
    const firstOpen = questions.findIndex((q) => !(q.id in answers));
    const [index, setIndex] = useState(firstOpen === -1 ? questions.length : firstOpen);

    // "Next" unmounts the focused button; keep focus in the dialog, on what
    // replaced it, so it is read out and Tab carries on from there.
    const heading = useRef<HTMLElement>(null);
    const shown = useRef(index);
    useEffect(() => {
        if (shown.current === index) return;
        shown.current = index;
        heading.current?.focus({ preventScroll: true });
    }, [index]);

    const correctCount = questions.filter((q) => answers[q.id] === q.answer).length;
    if (questions.length === 0) return <p>The cabinet is warming up. Come back after the next content update.</p>;

    if (index >= questions.length) {
        return (
            <div className="panel-stack trivia-done">
                <p className="trivia-score" ref={heading as React.RefObject<HTMLParagraphElement>} tabIndex={-1}>{correctCount}/{questions.length}</p>
                <p className="lead">
                    {correctCount === questions.length ? "Perfect run!" : "Run complete."} You earned {correctCount * TRIVIA_REWARD} bonus bolts.
                </p>
                <ul className="checklist">
                    {questions.map((q) => (
                        <li key={q.id} data-wrong={answers[q.id] !== q.answer || undefined}>
                            {q.prompt} <strong>{q.options[q.answer]}</strong>
                        </li>
                    ))}
                </ul>
            </div>
        );
    }

    const question = questions[index];
    const chosen = answers[question.id];
    const answered = chosen !== undefined;
    return (
        <div className="panel-stack">
            <p className="trivia-progress">
                Question {index + 1} of {questions.length} · <BoltIcon className="inline size-4" /> +{TRIVIA_REWARD} per correct answer
            </p>
            <h3 className="trivia-question" ref={heading as React.RefObject<HTMLHeadingElement>} tabIndex={-1}>{question.prompt}</h3>
            <div className="trivia-options" role="group" aria-label="Answers">
                {question.options.map((option, i) => {
                    const state = !answered ? undefined : i === question.answer ? "right" : i === chosen ? "wrong" : "idle";
                    return (
                        <button
                            key={option}
                            type="button"
                            data-state={state}
                            disabled={answered}
                            onClick={() => {
                                const correct = i === question.answer;
                                answerTrivia(question.id, i, correct, TRIVIA_REWARD);
                                if (correct) sound.correct();
                                else sound.wrong();
                            }}
                        >
                            <span className="trivia-letter" aria-hidden>{String.fromCharCode(65 + i)}</span>
                            {option}
                            {state === "right" && <CheckIcon className="ml-auto size-5" />}
                        </button>
                    );
                })}
            </div>
            {answered && (
                <div className="trivia-feedback" role="status">
                    <p><strong>{chosen === question.answer ? `Correct! +${TRIVIA_REWARD} bolts.` : "Not quite."}</strong> {question.explain}</p>
                    <button type="button" className="action action-primary" onClick={() => setIndex(index + 1)} autoFocus>
                        {index + 1 < questions.length ? "Next question" : "See results"}
                    </button>
                </div>
            )}
        </div>
    );
}

export function ProjectPanel({ projectId, number }: { projectId: string; number: number }) {
    const { content } = usePortfolio();
    const project = content.projects.find((p) => p.id === projectId);
    if (!project) return <p>This booth has been cleared out.</p>;
    return (
        <div className="panel-stack">
            <p className="kicker-line">
                Project {number}
                {project.language && <> · {project.language}</>}
                {project.stars > 0 && <> · ★ {project.stars}</>}
            </p>
            <p className="lead">{project.description}</p>
            <Chips items={project.tags} />
            <div className="actions">
                {project.liveUrl && (
                    <ExternalLink href={project.liveUrl} primary>
                        <PlayIcon className="size-4" /> Play demo
                    </ExternalLink>
                )}
                {project.repoUrl && (
                    <ExternalLink href={project.repoUrl} primary={!project.liveUrl}>
                        View code on GitHub
                    </ExternalLink>
                )}
            </div>
        </div>
    );
}

export function StatsPanel() {
    const { content } = usePortfolio();
    const languages = languageBreakdown(content.projects);
    const max = Math.max(1, ...languages.map((l) => l.count));
    const github = content.links.find((link) => link.kind === "github");
    const extra = content.projects.slice(MAX_BOOTHS);
    return (
        <div className="panel-stack">
            <dl className="metrics">
                <div>
                    <dt>Featured builds</dt>
                    <dd>{content.projects.length}</dd>
                </div>
                <div>
                    <dt>GitHub stars</dt>
                    <dd>{totalStars(content.projects)}</dd>
                </div>
            </dl>
            <section>
                <h3 className="panel-heading">Languages</h3>
                <ul className="bars">
                    {languages.map((entry) => (
                        <li key={entry.language}>
                            <span>{entry.language}</span>
                            <span className="bar" aria-hidden><span style={{ transform: `scaleX(${entry.count / max})` }} /></span>
                            <span>{entry.count}</span>
                        </li>
                    ))}
                </ul>
            </section>
            <section>
                <h3 className="panel-heading">Most-used tags</h3>
                <Chips items={topTags(content.projects)} tone="violet" />
            </section>
            {extra.length > 0 && (
                <section>
                    <h3 className="panel-heading">More in the archive</h3>
                    <ul className="checklist">
                        {extra.map((project) => (
                            <li key={project.id}>
                                {project.repoUrl ? <a href={project.repoUrl} target="_blank" rel="noopener noreferrer">{project.title}</a> : project.title}
                            </li>
                        ))}
                    </ul>
                </section>
            )}
            {github && (
                <div className="actions">
                    <ExternalLink href={github.url} primary>All repositories on GitHub</ExternalLink>
                </div>
            )}
        </div>
    );
}

export function ContactPanel() {
    const { content } = usePortfolio();
    const bolts = useGame((s) => s.bolts);
    const level = useGame((s) => s.level);
    const completed = useGame((s) => s.completed);
    const soundOn = useGame((s) => s.sound);
    const quality = useGame((s) => s.quality);
    const reducedMotion = useGame((s) => s.reducedMotion);
    const { busy, download } = useResumeDownload();
    const email = content.profile.email;
    const links = content.links.filter((link) => link.kind !== "email");
    const total = level?.bolts.length ?? 0;

    return (
        <div className="panel-stack">
            <div className="victory">
                <p className="victory-title">Mission complete</p>
                <p className="victory-stats">
                    <span><BoltIcon className="inline size-5" /> {bolts} bolts{total ? ` (${Math.min(bolts, total)}/${total} on the floor)` : ""}</span>
                    <span><CheckIcon className="inline size-5" /> {completed.length}/{SECTION_IDS.length} sections</span>
                </p>
            </div>
            <p className="lead">
                Thanks for walking the corridor. {content.profile.availability ? `${content.profile.availability}. ` : ""}The fastest way to reach me is email.
            </p>
            <div className="actions">
                <a className="action action-primary" href={`mailto:${email}`}>Email {email}</a>
                <button type="button" className="action" onClick={() => void download()} disabled={busy}>
                    <PageIcon className="size-4" /> {busy ? "Preparing PDF…" : "Download resume"}
                </button>
                {links.map((link) => (
                    <ExternalLink key={link.id} href={link.url}>{link.label}</ExternalLink>
                ))}
            </div>
            <div className="actions">
                <button
                    type="button"
                    className="action"
                    onClick={() => {
                        const spawn = level?.spawnZ ?? 2;
                        resetGame({ sound: soundOn, quality, reducedMotion });
                        resetRuntime(spawn);
                        // Cut to the title shot instead of flying back down the corridor.
                        fx.snapCamera = true;
                        fx.confetti = 0;
                    }}
                >
                    Play again
                </button>
                <a className="action" href={classicHref} onClick={() => rememberView("classic")}>Classic view</a>
            </div>
        </div>
    );
}
