export function topicCatalog(library,sessions) {
  const topics = new Map(library.map(topic=>[topic.id,{...topic,dates:[]}]));
  for(const session of sessions) for(const lesson of session.lessons || []) {
    if(!lesson.sourceTopic && lesson.kpis?.length) {
      topics.set(lesson.id,{id:lesson.id,title:lesson.title,description:lesson.description,
        kpis:lesson.kpis.map(({name,maximum})=>({name,maximum})),dates:[],previous:true});
    }
  }
  for(const session of sessions) for(const lesson of session.lessons || []) {
    const topic=topics.get(lesson.sourceTopic || lesson.id);
    if(topic && !topic.dates.includes(session.date))topic.dates.push(session.date);
  }
  return [...topics.values()];
}
