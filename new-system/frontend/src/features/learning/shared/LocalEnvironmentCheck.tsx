import {ChevronDown, Download} from 'lucide-react';
import {CopyableCode} from './CopyableCode';
import powerShellScript from './local-environment/local-environment-check.ps1?url';
import bashScript from './local-environment/local-environment-check.sh?url';
import '../../../styles/local-environment-check.css';

const platforms = [
  {
    name: 'Windows · PowerShell',
    file: 'local-environment-check.ps1',
    url: powerShellScript,
    shell: 'PowerShell',
    command: 'powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\\local-environment-check.ps1',
  },
  {
    name: 'macOS / Linux · Bash',
    file: 'local-environment-check.sh',
    url: bashScript,
    shell: 'Bash',
    command: 'bash ./local-environment-check.sh',
  },
];

export function LocalEnvironmentCheck() {
  return <details className="local-environment-check">
    <summary>本地环境体检 <ChevronDown size={16} aria-hidden="true"/></summary>
    <div className="local-environment-body">
      <p>下载适合你电脑的脚本，在脚本所在文件夹打开终端，再粘贴对应命令。报告留在本机，脚本只读检查。</p>
      <div className="local-environment-platforms">
        {platforms.map(({name, file, url, shell, command}) => <section key={file} aria-label={name}>
          <h4>{name}</h4>
          <a className="btn button secondary" href={url} download={file}>
            <Download size={16} aria-hidden="true"/> 下载 {file.endsWith('.ps1') ? '.ps1' : '.sh'}
          </a>
          <CopyableCode code={command} label={name + '运行命令'} buttonLabel={'复制 ' + shell + ' 命令'}/>
        </section>)}
      </div>
      <p>退出码 <code>0</code> 表示全部通过，<code>1</code> 表示有待处理项。Windows 命令的执行策略仅用于这次体检进程，请先查看下载的脚本。</p>
      <div className="local-environment-fixes" aria-label="常见卡点">
        <details>
          <summary>JDK 版本不对或找不到 JAVA_HOME</summary>
          <p>运行 <code>java -version</code> 和 <code>javac -version</code>，确认都指向 17–21 的同一套 JDK。JAVA_HOME 填 JDK 根目录，PATH 加它的 bin。重开终端后再确认，IDEA 的 Project SDK 也选工程需要的版本。</p>
          <a href="https://adoptium.net/installation/">JDK 安装与配置文档</a>
        </details>
        <details>
          <summary>Maven 找不到或仓库无法写入</summary>
          <p>运行 <code>mvn -v</code>。工程自带 Maven Wrapper 时，在本机开发中也可以用 <code>.\mvnw.cmd -v</code> 或 <code>./mvnw -v</code>，首次运行可能下载 Maven。检查 Maven 的 <code>settings.xml</code> 中 <code>localRepository</code> 指向的目录，默认是用户目录下的 <code>.m2/repository</code>。</p>
          <a href="https://maven.apache.org/install.html">Maven 安装</a> · <a href="https://maven.apache.org/settings.html#simple-values">仓库路径配置</a>
        </details>
        <details>
          <summary>MySQL 连不上</summary>
          <p>Windows 可打开 <code>services.msc</code>，Docker 可运行 <code>docker ps</code>，确认 MySQL 已启动。核对 JDBC 地址的端口，独立安装常用 <code>3306</code>，练习实例可能是 <code>13318</code>。端口通过、应用仍提示拒绝访问时，再在 IDEA 中核对项目使用的数据库账号和权限。</p>
          <a href="https://dev.mysql.com/doc/refman/en/starting-server.html">MySQL 服务启动文档</a>
        </details>
        <details>
          <summary>8080、5178 或 5188 已被占用</summary>
          <p>先按体检报告中的命令确认是哪个程序监听。若是自己启动的旧实例，可到原终端按 Ctrl+C。也可以为本地 Boot 项目另选空闲端口，并用同一端口打开网页。</p>
          <a href="https://docs.spring.io/spring-boot/how-to/webserver.html">Spring Boot 端口配置文档</a>
        </details>
        <details>
          <summary>终端找不到 Git</summary>
          <p>安装 Git 后重开终端，运行 <code>git --version</code>。IDEA 仍提示找不到时，在「设置 → 版本控制 → Git」核对可执行文件路径。</p>
          <a href="https://git-scm.com/install/">Git 安装入口</a>
        </details>
      </div>
    </div>
  </details>;
}
