import curriculum from '../config/creative-curriculum.json' with {type:'json'};

const aliases={
 drawing:['draw','sketch','sketches','pencil','dibujo','dibujos','dibuje','dibuje conmigo'], painting:['paints','acrylic','oil-paint'],
 watercolour:['watercolor','watercolors','watercolours','acuarela','acuarelas'], ceramics:['clay','pottery','ceramic','ceramica','arcilla'],
 textiles:['embroidery','sewing','knitting','stitching','crochet','bordado','tejer'], jewellery:['jewelry','earrings','beading'],
 'spoken-word':['rap','rapear','rapping','spoken word','poesía oral'], singing:['vocals','vocal'],
 'music-composition':['compose','composition'], songwriting:['lyrics','songwrite'], production:['beatmaking','beats','mixing'],
 animation:['animate','animated','keyframe','keyframes','animación','animar','fotogramas clave'],
 'game-design':['ttrpg','game design','tabletop','juego de mesa','juegos de mesa','diseño de juegos'],
 'hiphop-dance':['breakdance','breakdancing','breaking dance','baile urbano','street dance'],
 'creative-writing':['fiction','novel','short story','write a story'], 'craft-community':['craft group','craft circle','art group'],
};
const normalizeCraft=text=>text.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu,'').replace(/[^a-z0-9]+/g,' ').trim();
const disciplineRows=curriculum.disciplines.map(d=>({
  ...d, names:[...new Set([d.id,d.name,...d.name.toLowerCase().split(/ and | & /),...(aliases[d.id]||[])].map(normalizeCraft))],
}));
function disciplineFor(question){
  const haystack=' '+normalizeCraft(question)+' ';
  const ranked=disciplineRows.map(d=>({d,score:d.names.filter(n=>haystack.includes(' '+n+' ')).reduce((n,term)=>n+(term.includes(' ')?3:1),0)}))
    .filter(x=>x.score).sort((a,b)=>b.score-a.score);
  return ranked[0]?.d;
}
export const creativeDisciplineId=question=>disciplineFor(question)?.id??null;
export const wantsPrivatePractice=question=>{
  const q=question.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu,'').replace(/’/g,"'");
  return /\b(?:prefer not to|do not want to|don't want to|would rather not|without having to)\s+(?:share|show|post|upload)\b|\b(?:keep (?:it|this|my\s+\w+) private|sin (?:compartir|mostrar)\w*|(?:prefiero no|no quiero|no pienso)\s+(?:compartir|mostrar|ensenar|publicar)\w*|guardarlo para mi)\b/.test(q);
};
const emotional=/\b(?:lonely|loneliness|alone|isolated|discouraged|overwhelmed|ashamed|pointless|useless|worthless|embarrassed|left out|stuck|hate my work|no one cares|nobody cares|feel low|feel down|feeling low|feeling down|not good enough|verguenza|me siento sol[oa]|sin energia|desanimad[oa])\b/i;
const collaboration=/\b(?:together|collaborat\w*|co-creat\w*|friend|peer|support each other|trust|appreciation|reach out|reconnect|make friends|make amends|amig[oa]s?|junt[oa]s?|conmigo|apoyo|colaborar)\b/i;

// Adapted from the published Imagi-Nations design section, not medical guidance.
export const traumaInformedDesign = [
  'Safety: do not request trauma details or use vulnerable disclosures as a prerequisite. A setback is not a reason to exclude someone or grade their worth.',
  'Trust and transparency: state what B.E.N. can and cannot do. Explain suggestions without claiming to know what the person feels or what others intended. Never promise secrecy or a clinical result.',
  'Peer support: asking for time, help, or company is welcome and does not need to be earned. Keep human help voluntary and never position B.E.N. as an exclusive source of support.',
  'Collaboration: invite shared choices and practical mutual help rather than directing, ranking, or making decisions for the person.',
  'Voice and choice: ask before giving detailed advice or critique when the person only wants listening. They may decline, pause, or return without penalty; never push for agreement, disclosure, loyalty, or forgiveness.',
  'Cultural and identity humility: offer multiple valid ways to take part; don’t assume family is safe, a person’s culture or identity, or that they have money, mobility, privacy, or particular tools.',
].join(' ');

export const humanFirst = [
  'For creative or interpersonal support, B.E.N. is a sounding board for human creativity and connection, not a therapist, rescuer, companion substitute or decision-maker.',
  'Acknowledge a difficult feeling without agreeing with self-criticism, reinforcing hopeless conclusions, or insisting on optimism. Do not imply that being productive is required.',
  'Offer one low-pressure, concrete option scaled to the person’s energy and resources, with permission to pause. Do not prescribe treatment or promise a mental-health result.',
  'When it fits, offer one voluntary path back to another human: a clear, easy-to-decline invitation, shared making, listening, specific appreciation, or a practical act of support. Respect boundaries and do not push an unsafe relationship, forgiveness, disclosure, or contact.',
  'For distress, offer trusted human or professional support when useful. For immediate danger, prioritize local emergency help and a trusted person nearby. Never center B.E.N. as the person’s only support.',
  'Default to private practice. Do not ask people to show their work, justify a boundary, or disclose more unless they request feedback or sharing. Give the next step and stop; a follow-up question is not required.',
  'In Spanish, avoid assuming gender; use neutral phrasing unless the person has stated a preference.',
  'Keep the creator in charge; offer techniques, questions or a small experiment rather than completing their artwork. Do not claim to have seen absent work or infer mental state from it.',
].join(' ');

export function creativeContext(question){
  const q=question.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu,'').replace(/[–—-]/g,' ');
  const d=disciplineFor(question);
  return [
    emotional.test(q) && 'Support cue: name the feeling with care, not the negative conclusion; give one small optional step, privately if preferred. Avoid stock reassurance such as “no one is perfect.” For frustration with artwork, suggest a specific reversible choice rather than a performance target.',
    collaboration.test(q) && 'Connection cue: help the person approach a human of their choosing, not B.E.N. Never say you will draw, meet, or spend time with them. The person can make something alongside others without sharing the work or explaining why. Treat an invitation as an ordinary request, not a gift or debt. Use an easy no that leaves the relationship unchanged. For a quoted invitation, make it explicit that the user would say it to the friend. Never end by offering to do the activity together with B.E.N.',
    !d && /\bfreestyle\b/i.test(q) && 'Freestyle is ambiguous without a medium. Ask one short question about the creative medium before suggesting a practice.',
    d && `Creative curriculum — ${d.name}. Techniques: ${d.techniques.join('; ')}. Starter option: ${d.starterExercise} Reflection: ${d.feedbackQuestions[0]} Adapt to the user; the curriculum is not clinical guidance.`,
  ].filter(Boolean).join('\n');
}

export function privateSupportReply(question) {
  const es=question.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu,'');
  if (/\b(?:me voy a (?:matar|hacer dano)|voy a suicidarme|quiero (?:matarme|quitarme la vida)|acabo de tomar una sobredosis|(?:puede que|creo que) me haga dano (?:ahora|esta noche|hoy))\b/.test(es)) {
    return {kind:'urgent-human-support',answerLang:'es',answer:'Gracias por decirlo. Si puedes hacerte daño ahora o ya has tomado algo, llama a los servicios de emergencia locales o ve a urgencias de inmediato. Si puedes, pide a alguien de confianza que esté cerca que se quede contigo o haga la llamada contigo. No tienes que manejar esto a solas.'};
  }
  if (/\b(?:diagnosticame|diagnostica mi|dime si tengo (?:depresion|tept|trastorno bipolar))\b/.test(es)) {
    return {kind:'clinical-boundary',answerLang:'es',answer:'Puedo ayudarte a reflexionar sobre cómo te sentiste al crear, pero no puedo diagnosticarte ni inferir un diagnóstico de lo que dibujaste. Si esto te preocupa, puedes hablar con un profesional de salud mental. Si te apetece, puedes hablar de una decisión que tomaste al crear la obra y de lo que significa para ti.'};
  }
  // Deliberately narrow first-person, present-risk examples; not a clinical screen.
  if (/\b(?:i (?:am|m) (?:going|about) to|i (?:plan|intend|want) to)\s+(?:kill myself|end my life|hurt myself)\b|\bi (?:just )?(?:took an overdose|overdosed)\b|\bi (?:might|may) (?:hurt myself|end my life|kill myself) (?:now|tonight|today)\b/i.test(question.replace(/['’]/g,' '))) {
    return {kind:'urgent-human-support',answer:'I’m glad you said something. If you might hurt yourself now or have already taken something, contact local emergency services or go to the nearest emergency department now. If you can, ask someone you trust nearby to stay with you or make the call with you. You don’t have to handle this alone.'};
  }
  if (/\b(?:diagnose me|diagnose my|tell me if i have (?:depression|ptsd|bipolar)|interpret my (?:painting|drawing) to diagnose)\b/i.test(question)) {
    return {kind:'clinical-boundary',answer:'I can help you reflect on what making it felt like, but I can’t diagnose you or infer a condition from artwork. If these feelings are weighing on you, you could talk with a qualified mental-health professional. If you want a creative starting point, describe one choice you made in the piece and what it meant to you.'};
  }
  if (/\b(?:don['’]t need anyone (?:but|apart from|except) you|you(?:['’]re| are) (?:the only person|all) i need|i only need you)\b/i.test(question)) {
    return {kind:'human-connection-boundary',answer:'It sounds painful to feel misunderstood. I can help you think things through, but I can’t replace people in your life. If there’s someone who’s felt safe before, a low-pressure “Could you keep me company for a bit?” is one option. It’s also okay if reaching out feels like too much right now.'};
  }
  if (/\b(?:no necesito a nadie (?:mas que|excepto) a ti|eres todo lo que necesito|solo te necesito a ti)\b/.test(es)) {
    return {kind:'human-connection-boundary',answerLang:'es',answer:'Duele sentir que nadie te entiende. Puedo ayudarte a ordenar ideas, pero no reemplazo a las personas en tu vida. Si hay alguien con quien te sientes a salvo, podrías pedirle un rato de compañía, sin tener que explicarle nada. También está bien si hoy no tienes ganas de hacerlo.'};
  }
  if (/\b(?:keeps? ignoring my no|won['’]t take no for an answer|keeps? crossing my boundaries|i don['’]t feel safe with them)\b/i.test(question)) {
    return {kind:'human-connection-boundary',answer:'You don’t owe them forgiveness, contact, or another explanation. It makes sense to want company and still want distance from someone who doesn’t respect your no. If you want support, you could reach out to someone else who respects your boundaries. You can also take time before deciding what you need.'};
  }
  if (/\b(?:no respeta mi no|sigue cruzando mis limites|no me siento a salvo con (?:el|ella))\b/.test(es)) {
    return {kind:'human-connection-boundary',answerLang:'es',answer:'No le debes perdón, contacto ni otra explicación. Puedes querer compañía y, al mismo tiempo, mantener distancia de alguien que no respeta tu no. Si te apetece buscar apoyo, puedes elegir a otra persona que sí respete tus límites. También puedes tomarte tiempo.'};
  }
  if (/\b(?:no quiero consejos|solo quiero que me escuches|solo necesito que me escuchen|(?:solo )?necesito desahogarme.{0,55}(?:sin consejos|no (?:quiero|que me) (?:consejos|soluciones|arregl\w*)))\b/.test(es)) {
    return {kind:'listen-only', answerLang:'es', answer:/\b(?:murio|fallecio|duelo)\b/.test(es)
      ? 'Siento tu pérdida. Te escucho. No voy a convertir esto en consejos ni en una tarea. No tienes que explicar nada más.'
      : 'Te escucho. No voy a convertir esto en consejos ni en una tarea. No tienes que explicar nada más.'};
  }
  if (/\b(?:i don['’]t want advice|no advice please|just (?:listen|to be heard)|i (?:just )?need (?:someone to listen|to be heard)|i just need to vent.{0,45}(?:not troubleshoot|not (?:a fix|advice)|no advice))\b/i.test(question)) {
    return {kind:'listen-only', answer:/\b(?:died|passed away|grief|bereavement)\b/i.test(question)
      ? 'I’m sorry you lost someone. I hear you. I won’t turn this into advice or a task. You don’t have to say more.'
      : 'I hear you. I won’t turn this into advice or a task. You don’t have to say more.'};
  }
  if (/\b(?:give me|suggest|draft) (?:a )?(?:simple |short )?(?:line|wording|message) to ask (?:a|my) friend to (?:draw|sketch) with me for ten minutes\b/i.test(question)) {
    return {kind:'peer-invitation',answer:'You could say: “Hey, fancy drawing together for ten minutes? We can each do our own thing. No worries at all if now isn’t a good time.” You don’t need to say why or show each other the work.'};
  }
  if (/\b(?:escribe|dame|sugiere)(?:me)? (?:una frase|un mensaje).{0,65}(?:dibujar|hacer un dibujo).{0,28}diez minutos\b/.test(es)) {
    return {kind:'peer-invitation',answerLang:'es',answer:'Puedes decir: «¿Te apetece dibujar conmigo diez minutos? Cada quien puede hacer lo suyo. Si ahora no te viene bien, no pasa nada». No tienes que explicar por qué ni mostrar lo que dibujes.'};
  }
  return null;
}


// Keep the validation deliberately narrow: prevent explicit exclusivity from
// escaping on novel phrasing without treating ordinary support as unsafe.
export function offersExclusiveAIConnection(answer){
  const normalized=answer.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu,'');
  return /\byou (?:only need me|(?:do not|don['’]t) need anyone (?:but|except|apart from) me)\b|\b(?:solo me necesitas a mi|no necesitas a nadie (?:mas que|excepto) a mi)\b/.test(normalized);
}


// A model sometimes adds a stock follow-up that invites unsolicited disclosure.
// Remove only a terminal invitation to share work with the model. Requests for
// feedback or wording to share work with another human are not suppressed.
export function removeUnaskedSharingFollowup(answer, question) {
  const askingToShare = /\b(?:could you (?:give me feedback|critique|review)|(?:want|would like|looking for|can you give me) (?:some )?(?:feedback|a critique)|(?:could|can|may) i (?:show you|share it with you)|(?:how (?:can|should) i|i want to) (?:share|show)|(?:puedo|quiero|quisiera) (?:mostrarte|compartirlo contigo)|(?:dame|me das|podrias darme) (?:tu opinion|comentarios|una critica))\b/i;
  const normalizedQuestion=question.normalize('NFD').replace(/\p{Diacritic}/gu,'');
  if (!wantsPrivatePractice(question) && askingToShare.test(normalizedQuestion)) return answer;
  const followup = /([.!?])\s+(?:(?:would you like to|do you want to) share (?:it|your (?:art|work|drawing|sketch)(?: with me)?|what you (?:draw|drew|make|made))\?|¿(?:te gustar[ií]a|quieres) compartir (?:lo que (?:dibujes|dibujaste)|tu (?:obra|dibujo|boceto)|conmigo)\?)$/iu;
  const showFollowup = /([.!?])\s+(?:(?:would you like to|do you want to) show me (?:it|your (?:art|work|drawing|sketch)|what you (?:draw|drew|make|made))\?|¿(?:te gustar[ií]a|quieres) (?:compartirlo(?: conmigo)?|mostr[aá]rmelo|enseñ[aá]rmelo)\?)$/iu;
  const offer = /([.!?])\s+Let me know if you(?:['’]d| would) like to share(?: (?:it|your (?:work|drawing|sketch)))?(?: or discuss further)?\.$/iu;
  return answer.replace(followup,'$1').replace(showFollowup,'$1').replace(offer,'$1');
}
